import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

export enum SagaStatus {
  STARTED = 'started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  COMPENSATING = 'compensating',
  COMPENSATED = 'compensated',
}

export enum SagaStepStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  COMPENSATED = 'compensated',
}

// Register enums for GraphQL
registerEnumType(SagaStatus, {
  name: 'SagaStatus',
  description: 'Saga status enumeration',
});

registerEnumType(SagaStepStatus, {
  name: 'SagaStepStatus',
  description: 'Saga step status enumeration',
});

export interface SagaStep {
  stepName: string;
  status: SagaStepStatus;
  command?: any;
  response?: any;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
  compensationCommand?: any;
  compensatedAt?: Date;
}

@ObjectType()
@Entity('order_sagas')
@Index(['orderId'])
@Index(['sagaType'])
@Index(['status'])
@Index(['createdAt'])
export class OrderSaga {
  @Field(() => ID)
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Field()
  @Column('uuid')
  @Index()
  orderId: string;

  @Field()
  @Column()
  @Index()
  sagaType: string;

  @Field(() => SagaStatus)
  @Column({
    type: 'enum',
    enum: SagaStatus,
    default: SagaStatus.STARTED,
  })
  status: SagaStatus;

  @Field()
  @Column('jsonb')
  steps: SagaStep[];

  @Field()
  @Column('jsonb')
  sagaData: any;

  @Field({ nullable: true })
  @Column({ nullable: true })
  correlationId?: string;

  @Field({ nullable: true })
  @Column({ nullable: true })
  parentSagaId?: string;

  @Field({ nullable: true })
  @Column('text', { nullable: true })
  errorMessage?: string;

  @Field({ nullable: true })
  @Column('jsonb', { nullable: true })
  errorDetails?: any;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  startedAt?: Date;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  failedAt?: Date;

  @Field({ nullable: true })
  @Column({ type: 'timestamp', nullable: true })
  compensatedAt?: Date;

  @Field()
  @CreateDateColumn()
  createdAt: Date;

  @Field()
  @UpdateDateColumn()
  updatedAt: Date;

  // Helper methods for saga management
  addStep(stepName: string, command?: any): void {
    const step: SagaStep = {
      stepName,
      status: SagaStepStatus.PENDING,
      command,
      startedAt: new Date(),
    };
    
    if (!this.steps) {
      this.steps = [];
    }
    
    this.steps.push(step);
  }

  updateStepStatus(stepName: string, status: SagaStepStatus, response?: any, error?: string): void {
    const step = this.steps?.find(s => s.stepName === stepName);
    if (step) {
      step.status = status;
      step.response = response;
      step.error = error;
      
      if (status === SagaStepStatus.COMPLETED || status === SagaStepStatus.FAILED) {
        step.completedAt = new Date();
      }
    }
  }

  compensateStep(stepName: string, compensationCommand: any): void {
    const step = this.steps?.find(s => s.stepName === stepName);
    if (step) {
      step.compensationCommand = compensationCommand;
      step.status = SagaStepStatus.COMPENSATED;
      step.compensatedAt = new Date();
    }
  }

  getCurrentStep(): SagaStep | undefined {
    return this.steps?.find(step => 
      step.status === SagaStepStatus.PENDING || 
      step.status === SagaStepStatus.IN_PROGRESS
    );
  }

  getCompletedSteps(): SagaStep[] {
    return this.steps?.filter(step => step.status === SagaStepStatus.COMPLETED) || [];
  }

  getFailedSteps(): SagaStep[] {
    return this.steps?.filter(step => step.status === SagaStepStatus.FAILED) || [];
  }

  isCompleted(): boolean {
    return this.status === SagaStatus.COMPLETED;
  }

  isFailed(): boolean {
    return this.status === SagaStatus.FAILED;
  }

  isCompensating(): boolean {
    return this.status === SagaStatus.COMPENSATING;
  }

  canCompensate(): boolean {
    return this.status === SagaStatus.FAILED && this.getCompletedSteps().length > 0;
  }

  static create(
    orderId: string,
    sagaType: string,
    sagaData: any,
    correlationId?: string,
    parentSagaId?: string,
  ): OrderSaga {
    const saga = new OrderSaga();
    saga.orderId = orderId;
    saga.sagaType = sagaType;
    saga.sagaData = sagaData;
    saga.correlationId = correlationId;
    saga.parentSagaId = parentSagaId;
    saga.status = SagaStatus.STARTED;
    saga.steps = [];
    saga.startedAt = new Date();
    return saga;
  }
}