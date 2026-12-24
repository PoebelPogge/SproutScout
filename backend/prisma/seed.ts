import { PrismaClient } from '@prisma/client';
import { DEFAULT_EVENT_TYPES } from '../src/event-types/default-event-types';

const prisma = new PrismaClient();

async function main() {
  for (const eventType of DEFAULT_EVENT_TYPES) {
    await prisma.eventType.upsert({
      where: { slug: eventType.slug },
      update: {},
      create: eventType,
    });
  }

  await prisma.mqttSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  console.log('Seeded default SproutScout event types and MQTT settings.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
