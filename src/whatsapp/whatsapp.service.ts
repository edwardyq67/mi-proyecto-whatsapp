import { Injectable, Logger } from '@nestjs/common';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  WAMessage,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import * as fs from 'fs/promises';
import { ProductsService } from 'src/products/products.service';
import { CategoriesService } from 'src/categories/categories.service';

@Injectable()
export class WhatsappService {
  private sessions: Map<
    string,
    {
      sock: any;
      qrCode: string | null;
      isConnectedFlag: boolean;
      qrCodeTimeout: NodeJS.Timeout | null;
    }
  > = new Map();

  private conversationState: Map<string, { lastBotResponse: number }> = new Map();

  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private readonly productsService: ProductsService,
    private readonly categoriesService: CategoriesService,
  ) {}


  async connectToWhatsApp(authId: string) {
    const sessionPath = `auth_info_baileys_${authId}`;
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);

    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
    });

    this.sessions.set(authId, {
      sock,
      qrCode: null,
      isConnectedFlag: false,
      qrCodeTimeout: null,
    });

    sock.ev.on('connection.update', (update) => {
      const session = this.sessions.get(authId);
      if (!session) return;

      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        session.qrCode = qr;
        this.logger.log(
          `Nuevo QR generado para ${authId}. Accede en /whatsapp/qr?id=${authId}`,
        );
        if (session.qrCodeTimeout) clearTimeout(session.qrCodeTimeout);
        session.qrCodeTimeout = setTimeout(() => {
          session.qrCode = null;
          this.logger.log(`El código QR para ${authId} ha expirado.`);
        }, 20000);
      }

      if (connection === 'close') {
        session.isConnectedFlag = false;
        session.qrCode = null;
        if (session.qrCodeTimeout) {
          clearTimeout(session.qrCodeTimeout);
          session.qrCodeTimeout = null;
        }
        const shouldReconnect =
          (lastDisconnect?.error as Boom)?.output?.statusCode !==
          DisconnectReason.loggedOut;
        this.logger.error(
          `Conexión para ${authId} cerrada: `,
          lastDisconnect?.error,
          `, reconectando: `,
          shouldReconnect,
        );
        if (shouldReconnect) {
          this.connectToWhatsApp(authId);
        }
      } else if (connection === 'open') {
        session.isConnectedFlag = true;
        session.qrCode = null;
        this.logger.log(`Conexión abierta para ${authId}`);
      }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async (m) => {
      const msg = m.messages[0];
      if (!msg.key.fromMe && m.type === 'notify') {
        this.handleMessage(msg, authId);
      }
    });
  }

  private async handleMessage(message: WAMessage, authId: string) {
    const session = this.sessions.get(authId);
    if (!session) return;

    const sender = message.key.remoteJid;
    if (!sender) return;

    // --- LÓGICA DE PAUSA DE 10 MINUTOS ---
    const now = Date.now();
    const userState = this.conversationState.get(sender);

    if (userState) {
      const timeSinceLastBotResponse = now - userState.lastBotResponse;
      const tenMinutesInMillis = 10 * 60 * 1000;

      if (timeSinceLastBotResponse < tenMinutesInMillis) {
        this.logger.log(`Bot en pausa para ${sender}. Ignorando mensaje.`);
        return; // El bot no responde, permitiendo la intervención humana.
      }
    }
    // --- FIN DE LA LÓGICA DE PAUSA ---

    const sock = session.sock;
    const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));
    const text = message.message?.conversation || message.message?.extendedTextMessage?.text;

    if (!text) return;

    this.logger.log(`Procesando mensaje de ${sender}: ${text}`);
    const command = text.toLowerCase().trim();

    let responseText = '';

    try {
      const [categories, products] = await Promise.all([
        this.categoriesService.findAll(),
        this.productsService.findAll(),
      ]);

      const matchedCategory = categories.find(cat => command.includes(cat.name.toLowerCase()));
      if (matchedCategory) {
        const categoryProducts = products.filter(p => p.categoryId === matchedCategory.id);
        if (categoryProducts.length > 0) {
          responseText = `Excelente, aquí tienes los productos de la categoría *${matchedCategory.name}*:\n\n`;
          responseText += categoryProducts.map(p => `• *${p.name}* - S/ ${p.price.toFixed(2)}`).join('\n');
        } else {
          responseText = `Actualmente no tenemos productos en la categoría *${matchedCategory.name}*.`;
        }
      } else {
        const matchedProduct = products.find(p => command.includes(p.name.toLowerCase().split(' ')[0]));
        if (matchedProduct) {
          responseText = `¡Claro! Aquí tienes los detalles de *${matchedProduct.name}*:\n\n`;
          responseText += `*Descripción:* ${matchedProduct.description}\n`;
          responseText += `*Precio:* S/ ${matchedProduct.price.toFixed(2)}\n`;
          responseText += `*Stock disponible:* ${matchedProduct.stock} unidades`;
        } else {
          responseText = '¡Hola! Bienvenido a nuestra tienda. ¿En qué podemos ayudarte?\n\n';
          responseText += 'Estas son nuestras categorías disponibles:\n';
          responseText += categories.map(cat => `• ${cat.name}`).join('\n');
          responseText += '\n\nEscribe el nombre de una categoría para ver sus productos.';
        }
      }

      const randomDelay = Math.floor(Math.random() * 1500) + 500;
      await sock.sendPresenceUpdate('composing', sender);
      await delay(randomDelay);
      await sock.sendPresenceUpdate('paused', sender);
      await sock.sendMessage(sender, { text: responseText });

      // CRUCIAL: Actualizar la marca de tiempo después de responder.
      this.conversationState.set(sender, { lastBotResponse: Date.now() });

    } catch (error) {
      this.logger.error('Error al procesar el mensaje conversacional:', error);
      await sock.sendMessage(sender, { text: 'Lo siento, estoy teniendo problemas para procesar tu solicitud en este momento.' });
    }
  }

  async sendMessage(authId: string, to: string, text: string) {
    const session = this.sessions.get(authId);
    if (session && session.sock) {
      await session.sock.sendMessage(to, { text });
      this.logger.log(`Mensaje enviado a ${to} para la sesión ${authId}`);
    } else {
      this.logger.error(
        `El socket de WhatsApp no está inicializado para la sesión ${authId}.`,
      );
    }
  }

  getQrCode(authId: string): string | null {
    const session = this.sessions.get(authId);
    return session ? session.qrCode : null;
  }

  isConnected(authId: string): boolean {
    const session = this.sessions.get(authId);
    return session ? session.isConnectedFlag : false;
  }

  async logout(authId: string): Promise<{ success: boolean; message: string }> {
    const session = this.sessions.get(authId);

    if (session && session.sock) {
      try {
        await session.sock.logout();
        this.logger.log(`Sesión ${authId} desconectada correctamente.`);
      } catch (error) {
        this.logger.error(`Error al desconectar la sesión ${authId}:`, error);
      }
    }

    this.sessions.delete(authId);

    const sessionPath = `auth_info_baileys_${authId}`;
    try {
      await fs.rm(sessionPath, { recursive: true, force: true });
      this.logger.log(`Carpeta de sesión ${sessionPath} eliminada.`);
      return { success: true, message: `Sesión ${authId} y sus datos han sido eliminados.` };
    } catch (error) {
      this.logger.error(`Error al eliminar la carpeta de sesión ${sessionPath}:`, error);
      if (error.code === 'ENOENT') {
        return { success: true, message: `La sesión ${authId} ya no existía, limpieza completada.` };
      }
      return { success: false, message: `Error al eliminar los archivos de la sesión ${authId}.` };
    }
  }
}