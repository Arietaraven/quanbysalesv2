import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface CostUpdateEvent {
  equipmentIds?: string[];
  type: 'pdf_update' | 'manual_update' | 'supplier_update';
  timestamp: Date;
}

@Injectable({
  providedIn: 'root'
})
export class CostUpdateService {
  private costUpdateSubject = new BehaviorSubject<CostUpdateEvent | null>(null);

  constructor() {}

  // Method to emit cost update events
  notifyCostUpdate(event: CostUpdateEvent): void {
    console.log('Cost update service: Notifying cost update', event);
    this.costUpdateSubject.next(event);
  }

  // Method to subscribe to cost update events
  onCostUpdate(): Observable<CostUpdateEvent | null> {
    return this.costUpdateSubject.asObservable();
  }

  // Method to notify when PDF cost updates are applied
  notifyPdfCostUpdate(equipmentIds: string[]): void {
    console.log('CostUpdateService: Notifying PDF cost update for equipment IDs:', equipmentIds);
    this.notifyCostUpdate({
      equipmentIds,
      type: 'pdf_update',
      timestamp: new Date()
    });
  }

  // Method to notify when manual cost updates are applied
  notifyManualCostUpdate(equipmentIds: string[]): void {
    console.log('CostUpdateService: Notifying manual cost update for equipment IDs:', equipmentIds);
    this.notifyCostUpdate({
      equipmentIds,
      type: 'manual_update',
      timestamp: new Date()
    });
  }

  // Method to notify when supplier cost updates are applied
  notifySupplierCostUpdate(equipmentIds: string[]): void {
    this.notifyCostUpdate({
      equipmentIds,
      type: 'supplier_update',
      timestamp: new Date()
    });
  }
} 