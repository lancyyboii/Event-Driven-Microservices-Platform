import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { OrderSaga, SagaStatus } from '../entities/order-saga.entity';

@Injectable()
export class OrderSagaRepository {
  constructor(
    @InjectRepository(OrderSaga)
    private orderSagaRepository: Repository<OrderSaga>,
  ) {}

  async create(sagaData: Partial<OrderSaga>): Promise<OrderSaga> {
    const saga = this.orderSagaRepository.create(sagaData);
    return this.orderSagaRepository.save(saga);
  }

  async findById(id: string): Promise<OrderSaga | null> {
    return this.orderSagaRepository.findOne({
      where: { id },
    });
  }

  async findByOrderId(orderId: string): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { orderId },
      order: { createdAt: 'DESC' },
    });
  }

  async findBySagaType(sagaType: string): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { sagaType },
      order: { createdAt: 'DESC' },
    });
  }

  async findByStatus(status: SagaStatus): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { status },
      order: { createdAt: 'ASC' },
    });
  }

  async findByStatuses(statuses: SagaStatus[]): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { status: In(statuses) },
      order: { createdAt: 'ASC' },
    });
  }

  async findByCorrelationId(correlationId: string): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { correlationId },
      order: { createdAt: 'ASC' },
    });
  }

  async findByParentSagaId(parentSagaId: string): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { parentSagaId },
      order: { createdAt: 'ASC' },
    });
  }

  async update(id: string, updateData: Partial<OrderSaga>): Promise<OrderSaga | null> {
    await this.orderSagaRepository.update(id, updateData);
    return this.findById(id);
  }

  async updateStatus(id: string, status: SagaStatus): Promise<OrderSaga | null> {
    const updateData: Partial<OrderSaga> = { status };

    // Set completion timestamps based on status
    switch (status) {
      case SagaStatus.COMPLETED:
        updateData.completedAt = new Date();
        break;
      case SagaStatus.FAILED:
        updateData.failedAt = new Date();
        break;
      case SagaStatus.COMPENSATED:
        updateData.compensatedAt = new Date();
        break;
    }

    await this.orderSagaRepository.update(id, updateData);
    return this.findById(id);
  }

  async updateSteps(id: string, steps: any[]): Promise<OrderSaga | null> {
    await this.orderSagaRepository.update(id, { steps });
    return this.findById(id);
  }

  async updateSagaData(id: string, sagaData: any): Promise<OrderSaga | null> {
    await this.orderSagaRepository.update(id, { sagaData });
    return this.findById(id);
  }

  async setError(id: string, errorMessage: string, errorDetails?: any): Promise<OrderSaga | null> {
    await this.orderSagaRepository.update(id, {
      status: SagaStatus.FAILED,
      errorMessage,
      errorDetails,
      failedAt: new Date(),
    });
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.orderSagaRepository.delete(id);
    return result.affected > 0;
  }

  async findActiveSagas(): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: {
        status: In([SagaStatus.STARTED, SagaStatus.IN_PROGRESS, SagaStatus.COMPENSATING]),
      },
      order: { createdAt: 'ASC' },
    });
  }

  async findCompletedSagas(): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: {
        status: In([SagaStatus.COMPLETED, SagaStatus.COMPENSATED]),
      },
      order: { completedAt: 'DESC' },
    });
  }

  async findFailedSagas(): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { status: SagaStatus.FAILED },
      order: { failedAt: 'DESC' },
    });
  }

  async findSagasRequiringCompensation(): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { status: SagaStatus.FAILED },
      order: { failedAt: 'ASC' },
    });
  }

  async findTimeoutSagas(timeoutMinutes: number = 30): Promise<OrderSaga[]> {
    const timeoutDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);
    
    return this.orderSagaRepository
      .createQueryBuilder('saga')
      .where('saga.status IN (:...statuses)', {
        statuses: [SagaStatus.STARTED, SagaStatus.IN_PROGRESS],
      })
      .andWhere('saga.createdAt < :timeoutDate', { timeoutDate })
      .orderBy('saga.createdAt', 'ASC')
      .getMany();
  }

  async getSagaStatistics(): Promise<{
    totalSagas: number;
    statusBreakdown: Record<SagaStatus, number>;
    typeBreakdown: Record<string, number>;
    averageCompletionTime: number;
    successRate: number;
  }> {
    const totalSagas = await this.orderSagaRepository.count();

    // Status breakdown
    const statusResult = await this.orderSagaRepository
      .createQueryBuilder('saga')
      .select('saga.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('saga.status')
      .getRawMany();

    const statusBreakdown = Object.values(SagaStatus).reduce((acc, status) => {
      acc[status] = 0;
      return acc;
    }, {} as Record<SagaStatus, number>);

    statusResult.forEach(row => {
      statusBreakdown[row.status as SagaStatus] = parseInt(row.count);
    });

    // Type breakdown
    const typeResult = await this.orderSagaRepository
      .createQueryBuilder('saga')
      .select('saga.sagaType', 'sagaType')
      .addSelect('COUNT(*)', 'count')
      .groupBy('saga.sagaType')
      .getRawMany();

    const typeBreakdown = typeResult.reduce((acc, row) => {
      acc[row.sagaType] = parseInt(row.count);
      return acc;
    }, {} as Record<string, number>);

    // Average completion time for completed sagas
    const completedSagas = await this.orderSagaRepository.find({
      where: { status: SagaStatus.COMPLETED },
      select: ['createdAt', 'completedAt'],
    });

    const completionTimes = completedSagas
      .filter(saga => saga.completedAt)
      .map(saga => saga.completedAt!.getTime() - saga.createdAt.getTime());

    const averageCompletionTime = completionTimes.length > 0
      ? completionTimes.reduce((sum, time) => sum + time, 0) / completionTimes.length
      : 0;

    // Success rate
    const successfulSagas = statusBreakdown[SagaStatus.COMPLETED] + statusBreakdown[SagaStatus.COMPENSATED];
    const successRate = totalSagas > 0 ? (successfulSagas / totalSagas) * 100 : 0;

    return {
      totalSagas,
      statusBreakdown,
      typeBreakdown,
      averageCompletionTime,
      successRate,
    };
  }

  async findSagasByDateRange(startDate: Date, endDate: Date): Promise<OrderSaga[]> {
    return this.orderSagaRepository
      .createQueryBuilder('saga')
      .where('saga.createdAt >= :startDate', { startDate })
      .andWhere('saga.createdAt <= :endDate', { endDate })
      .orderBy('saga.createdAt', 'DESC')
      .getMany();
  }

  async findByIds(ids: string[]): Promise<OrderSaga[]> {
    return this.orderSagaRepository.find({
      where: { id: In(ids) },
    });
  }

  async exists(id: string): Promise<boolean> {
    const count = await this.orderSagaRepository.count({ where: { id } });
    return count > 0;
  }

  async count(filters?: {
    status?: SagaStatus;
    sagaType?: string;
    orderId?: string;
  }): Promise<number> {
    const where: any = {};

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.sagaType) {
      where.sagaType = filters.sagaType;
    }

    if (filters?.orderId) {
      where.orderId = filters.orderId;
    }

    return this.orderSagaRepository.count({ where });
  }

  async findOldCompletedSagas(daysOld: number = 30): Promise<OrderSaga[]> {
    const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
    
    return this.orderSagaRepository
      .createQueryBuilder('saga')
      .where('saga.status IN (:...statuses)', {
        statuses: [SagaStatus.COMPLETED, SagaStatus.COMPENSATED],
      })
      .andWhere('saga.completedAt < :cutoffDate OR saga.compensatedAt < :cutoffDate', { cutoffDate })
      .orderBy('saga.completedAt', 'ASC')
      .getMany();
  }

  async cleanup(daysOld: number = 30): Promise<number> {
    const oldSagas = await this.findOldCompletedSagas(daysOld);
    
    if (oldSagas.length === 0) {
      return 0;
    }

    const ids = oldSagas.map(saga => saga.id);
    const result = await this.orderSagaRepository.delete(ids);
    
    return result.affected || 0;
  }

  async retryFailedSaga(id: string): Promise<OrderSaga | null> {
    const saga = await this.findById(id);
    
    if (!saga || saga.status !== SagaStatus.FAILED) {
      return null;
    }

    // Reset saga to retry
    await this.orderSagaRepository.update(id, {
      status: SagaStatus.STARTED,
      errorMessage: null,
      errorDetails: null,
      failedAt: null,
      startedAt: new Date(),
    });

    return this.findById(id);
  }
}