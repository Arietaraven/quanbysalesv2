import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ClientService {
  private apiUrl = environment.API_URL;

  constructor(private http: HttpClient) {}

  async getClientsWithProjects(): Promise<any[]> {
    const response: any = await this.http.get(`${this.apiUrl}/clients-with-projects`).toPromise();
    return response.clients || [];
  }

  async getDeliveryReceipts(): Promise<any[]> {
    const response: any = await this.http.get(`${this.apiUrl}/delivery-receipts`).toPromise();
    return response.deliveryReceipts || [];
  }

  async getProjectsGroupedByClient(offset: number, pageSize: number): Promise<{ data: any[], total: number }> {
    const response: any = await this.http.get(`${this.apiUrl}/clients-with-projects?offset=${offset}&limit=${pageSize}`).toPromise();
    // The backend now returns { data: [...], total: number }
    return { data: response.data || [], total: response.total || 0 };
  }
}