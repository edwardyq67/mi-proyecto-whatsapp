import { Controller, Get, Res, Query, Post, Body, Delete } from '@nestjs/common';
import type { Response } from 'express';
import { WhatsappService } from './whatsapp.service';

// El @Controller define un controlador de NestJS. Todas las rutas definidas aquí
// tendrán el prefijo 'whatsapp' (ej. /whatsapp/qr).
@Controller('whatsapp')
export class WhatsappController {
  // El constructor inyecta dependencias. NestJS se encarga de crear y pasar la instancia de WhatsappService.
  constructor(private readonly whatsappService: WhatsappService) {}

  // @Get('qr') define una ruta para peticiones HTTP GET a /whatsapp/qr.
  // Se usa para obtener el código QR para iniciar sesión.
  @Get('qr')
  getQr(@Res() res: Response, @Query('id') authId: string) {
    // @Res() nos da acceso al objeto de respuesta de Express para un control más fino.
    // @Query('id') extrae el parámetro 'id' de la URL (ej. /qr?id=mi-sesion).
    if (!authId) {
      return res.status(400).send('Falta el parámetro de consulta authId.');
    }
    const qrCode = this.whatsappService.getQrCode(authId);
    if (qrCode) {
      // Si hay un QR, lo enviamos como texto plano.
      res.type('text/plain').send(qrCode);
    } else if (this.whatsappService.isConnected(authId)) {
      // Si ya está conectado, informamos al cliente.
      res.status(200).send(`La sesión de WhatsApp ${authId} ya está conectada.`);
    } else {
      // Si no hay QR y no está conectado, es que se está iniciando.
      res.status(202).send(`El código QR para la sesión ${authId} aún no está disponible. Por favor, espera.`);
    }
  }

  // @Get('status') define una ruta para peticiones HTTP GET a /whatsapp/status.
  // Se usa para verificar si una sesión específica está conectada.
  @Get('status')
  getStatus(@Query('id') authId: string) {
    if (!authId) {
      return { error: 'Falta el parámetro de consulta authId.' };
    }
    return { connected: this.whatsappService.isConnected(authId) };
  }

  // @Post('connect') define una ruta para peticiones HTTP POST a /whatsapp/connect.
  // Inicia el proceso de conexión para una sesión de WhatsApp.
  @Post('connect')
  async connect(@Query('id') authId: string) {
    if (!authId) {
      return { error: 'Falta el parámetro de consulta authId.' };
    }
    await this.whatsappService.connectToWhatsApp(authId);
    return { message: `Intentando conectar la sesión de WhatsApp para ${authId}.` };
  }

  // @Post('connect-by-number') define una ruta POST para iniciar una conexión usando un número de teléfono.
  // Esto crea un ID de sesión basado en el número.
  @Post('connect-by-number')
  async connectByNumber(@Body('phoneNumber') phoneNumber: string) {
    // @Body('phoneNumber') extrae el campo 'phoneNumber' del cuerpo de la petición POST.
    if (!phoneNumber) {
      return { error: 'Falta phoneNumber en el cuerpo de la solicitud.' };
    }
    const authId = `whatsapp_${phoneNumber}`;
    await this.whatsappService.connectToWhatsApp(authId);
    return { message: `Intentando conectar la sesión para ${phoneNumber}. Usa /whatsapp/qr?id=${authId} para obtener el QR.` };
  }

  // @Post('send-message') define una ruta POST para enviar un mensaje.
  @Post('send-message')
  async sendMessage(
    @Query('id') authId: string, // ID de la sesión que envía
    @Body('to') to: string, // Número de teléfono del destinatario
    @Body('message') message: string, // Contenido del mensaje
  ) {
    if (!authId || !to || !message) {
      return { error: 'Faltan authId, to, o message en la solicitud.' };
    }
    await this.whatsappService.sendMessage(authId, to, message);
    return { success: true, message: `Mensaje enviado a ${to} usando la sesión ${authId}.` };
  }

  // @Delete('logout') define una ruta para peticiones HTTP DELETE a /whatsapp/logout.
  // Se usa para cerrar la sesión y borrar los datos de autenticación.
  @Delete('logout')
  async logout(@Query('id') authId: string) {
    if (!authId) {
      return { error: 'Falta el parámetro de consulta authId.' };
    }
    return this.whatsappService.logout(authId);
  }
}
