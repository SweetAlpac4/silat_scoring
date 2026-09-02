import { PrismaClient } from "@prisma/client";

// Singleton biar dev-mode (tsx watch/hot reload) gak bikin banyak koneksi DB
export const prisma = new PrismaClient();
