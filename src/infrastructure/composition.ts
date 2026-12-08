import { AdsService } from '@/application/ads-service';
import { PrismaAdsRepository } from './persistence/prisma/repository';

const repository = new PrismaAdsRepository();
export const adsService = new AdsService(repository);
