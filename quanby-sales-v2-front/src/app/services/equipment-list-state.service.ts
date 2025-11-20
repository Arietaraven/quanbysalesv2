import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class EquipmentListStateService {
  state: any = null;
  scrollY: number = 0;
  equipmentList: any[] | null = null;

  saveState(state: any) {
    this.state = { ...state };
  }

  getState() {
    return this.state;
  }

  saveScrollPosition(y: number) {
    this.scrollY = y;
  }

  getScrollPosition(): number {
    return this.scrollY;
  }

  saveEquipmentList(list: any[] | null) {
    this.equipmentList = list;
  }

  getEquipmentList(): any[] | null {
    return this.equipmentList;
  }

  clear() {
    this.state = null;
    this.scrollY = 0;
    this.equipmentList = null;
  }
}
