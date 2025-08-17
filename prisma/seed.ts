import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Create categories
  const categoriesData = [
    { name: 'Electrónica' },
    { name: 'Libros' },
    { name: 'Ropa' },
    { name: 'Hogar' },
    { name: 'Deportes' },
    { name: 'Alimentos' },
    { name: 'Juguetes' },
  ];

  await prisma.category.createMany({
    data: categoriesData,
    skipDuplicates: true,
  });

  console.log(`Created/Updated categories`);

  // Get categories to associate with products
  const allCategories = await prisma.category.findMany();
  if (allCategories.length === 0) {
    console.error('No categories found, cannot seed products.');
    return;
  }

  const findCategoryId = (categoryName: string) => {
    const category = allCategories.find(c => c.name === categoryName);
    return category ? category.id : allCategories[0].id; // Fallback to first category
  };

  // Create products
  const productsData = [
    {
      name: 'Smartphone X1',
      description: 'Potente smartphone con cámara de 108MP y batería de larga duración.',
      price: 799.99,
      stock: 50,
      categoryId: findCategoryId('Electrónica'),
    },
    {
      name: 'Laptop Ultrabook',
      description: 'Diseño delgado y ligero, ideal para productividad y entretenimiento.',
      price: 1250.00,
      stock: 30,
      categoryId: findCategoryId('Electrónica'),
    },
    {
      name: 'Auriculares Inalámbricos',
      description: 'Sonido de alta fidelidad y cancelación de ruido activa.',
      price: 149.50,
      stock: 120,
      categoryId: findCategoryId('Electrónica'),
    },
    {
      name: 'El Señor de los Anillos',
      description: 'Clásico de la literatura fantástica por J.R.R. Tolkien.',
      price: 25.75,
      stock: 80,
      categoryId: findCategoryId('Libros'),
    },
    {
      name: '1984',
      description: 'Novela distópica de George Orwell que explora la vigilancia y el control.',
      price: 15.00,
      stock: 100,
      categoryId: findCategoryId('Libros'),
    },
    {
      name: 'Camiseta Algodón Orgánico',
      description: 'Camiseta suave y cómoda, 100% algodón orgánico.',
      price: 19.99,
      stock: 200,
      categoryId: findCategoryId('Ropa'),
    },
    {
      name: 'Pantalón Vaquero Slim Fit',
      description: 'Vaqueros modernos con corte ajustado, perfectos para el día a día.',
      price: 45.00,
      stock: 70,
      categoryId: findCategoryId('Ropa'),
    },
    {
      name: 'Juego de Sábanas King Size',
      description: 'Sábanas de algodón egipcio de 800 hilos para un descanso de lujo.',
      price: 89.90,
      stock: 40,
      categoryId: findCategoryId('Hogar'),
    },
    {
      name: 'Robot Aspirador Inteligente',
      description: 'Limpia tu hogar de forma autónoma con mapeo láser y control por app.',
      price: 350.25,
      stock: 25,
      categoryId: findCategoryId('Hogar'),
    },
    {
      name: 'Balón de Fútbol Profesional',
      description: 'Balón oficial de alta calidad para partidos y entrenamientos.',
      price: 36.50,
      stock: 60,
      categoryId: findCategoryId('Deportes'),
    },
    {
      name: 'Mancuernas Ajustables (Par)',
      description: 'Ideal para entrenamientos en casa, ajustables de 2kg a 20kg.',
      price: 99.99,
      stock: 35,
      categoryId: findCategoryId('Deportes'),
    },
    {
      name: 'Café de Grano Arábica (500g)',
      description: 'Café premium con notas a chocolate y caramelo, tostado medio.',
      price: 12.80,
      stock: 150,
      categoryId: findCategoryId('Alimentos'),
    },
    {
      name: 'Chocolate Negro 70% Cacao',
      description: 'Intenso sabor a cacao, ideal para los amantes del chocolate puro.',
      price: 4.25,
      stock: 200,
      categoryId: findCategoryId('Alimentos'),
    },
    {
      name: 'Set de Construcción Espacial',
      description: 'Juguete educativo para niños, fomenta la creatividad y la lógica.',
      price: 55.00,
      stock: 90,
      categoryId: findCategoryId('Juguetes'),
    },
    {
      name: 'Muñeca Interactiva con Accesorios',
      description: 'Muñeca que habla y canta, incluye ropa y accesorios.',
      price: 39.99,
      stock: 75,
      categoryId: findCategoryId('Juguetes'),
    },
  ];

  for (const productData of productsData) {
    await prisma.product.upsert({
      where: { name: productData.name },
      update: productData,
      create: productData,
    });
  }

  console.log(`Created/Updated ${productsData.length} products`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });