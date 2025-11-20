import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface EquipmentUpdateEvent {
  equipmentIds: string[];
  type: 'project_usage' | 'project_deletion' | 'material_update' | 'material_deletion' | 'cost_update' | 'quantity_update';
  timestamp: Date;
  details?: any;
}

@Injectable({
  providedIn: 'root'
})
export class EquipmentEventService {
  private equipmentUpdateSubject = new BehaviorSubject<EquipmentUpdateEvent | null>(null);

  constructor() {}

  // Method to emit equipment update events
  notifyEquipmentUpdate(event: EquipmentUpdateEvent): void {
    console.log('Equipment event service: Notifying equipment update', event);
    this.equipmentUpdateSubject.next(event);
  }

  // Method to subscribe to equipment update events
  onEquipmentUpdate(): Observable<EquipmentUpdateEvent | null> {
    return this.equipmentUpdateSubject.asObservable();
  }

  // Method to notify when equipment is used in a project
  notifyProjectUsage(equipmentIds: string[]): void {
    console.log('EquipmentEventService: Notifying project usage for equipment IDs:', equipmentIds);
    this.notifyEquipmentUpdate({
      equipmentIds,
      type: 'project_usage',
      timestamp: new Date()
    });
  }

  // Method to notify when a project is deleted (quantities restored)
  notifyProjectDeletion(equipmentIds: string[]): void {
    console.log('EquipmentEventService: Notifying project deletion for equipment IDs:', equipmentIds);
    this.notifyEquipmentUpdate({
      equipmentIds,
      type: 'project_deletion',
      timestamp: new Date()
    });
  }

  // Method to notify when project materials are updated
  notifyMaterialUpdate(equipmentIds: string[]): void {
    console.log('EquipmentEventService: Notifying material update for equipment IDs:', equipmentIds);
    this.notifyEquipmentUpdate({
      equipmentIds,
      type: 'material_update',
      timestamp: new Date()
    });
  }

  // Method to notify when project materials are deleted
  notifyMaterialDeletion(equipmentIds: string[]): void {
    console.log('EquipmentEventService: Notifying material deletion for equipment IDs:', equipmentIds);
    this.notifyEquipmentUpdate({
      equipmentIds,
      type: 'material_deletion',
      timestamp: new Date()
    });
  }

  // Method to notify when equipment quantities are updated
  notifyQuantityUpdate(equipmentIds: string[]): void {
    console.log('EquipmentEventService: Notifying quantity update for equipment IDs:', equipmentIds);
    this.notifyEquipmentUpdate({
      equipmentIds,
      type: 'quantity_update',
      timestamp: new Date()
    });
  }

  // Method to notify when equipment costs are updated
  notifyCostUpdate(equipmentIds: string[]): void {
    console.log('EquipmentEventService: Notifying cost update for equipment IDs:', equipmentIds);
    this.notifyEquipmentUpdate({
      equipmentIds,
      type: 'cost_update',
      timestamp: new Date()
    });
  }
} 