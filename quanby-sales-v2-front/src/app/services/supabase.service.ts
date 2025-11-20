import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Router } from '@angular/router';
import * as tf from '@tensorflow/tfjs';
import * as use from '@tensorflow-models/universal-sentence-encoder';
import { environment } from '../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Component } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

interface UserProfileUpdates {
  first_name?: string;
  last_name?: string;
  email?: string;
  profile_image?: string;
}


interface EquipmentMovement {
  inhouse_equipment_id: string;
  movement_type: string;
  borrow_request_id?: string | null;
  project_id?: string | null;
  movement_date: string;
  employee_id: string;
  status: string;
}
const SUPABASE_URL = environment.SUPABASE_URL;
const SUPABASE_KEY = environment.SUPABASE_KEY;

interface VectorSearchParams {
  query_embedding: number[];
  similarity_threshold: number;
  match_count: number;
}

interface VectorMatch {
  id: string;
  similarity: number;
}

interface Equipment {
  id: string;
  name: string;
  model: string;
  brand: string;
  supplier_cost: number;
  srp: number;
  quantity: number;
  description?: string;
  image?: string;
  category?: string;
}

interface EquipmentWithSimilarity extends Equipment {
  similarity: number;
}

@Injectable({
  providedIn: 'root',
})
export class SupabaseService {
  private supabase: SupabaseClient;
  private equipmentId: string | null = null;
  private model: any;
  private isModelLoading = false;
  private imageBucket = 'equipment-images';
  private currentUser: any;
  private apiUrl = environment.API_URL;



  constructor(private http: HttpClient, private dialog: MatDialog, private router: Router) {
    this.supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
    // Removed temporary session auto-expiry for testing
  }


  from(tableName: string) {
    return this.supabase.from(tableName);
  }

  rpc(functionName: string, params: any) {
    return this.supabase.rpc(functionName, params);
  }

  private handleError(error: any): string {
    console.error('❌ Supabase Error:', error);

    if (error.statusCode === '403') return 'Unauthorized action. Please check your permissions.';
    if (error.statusCode === '401') return 'You must be logged in to perform this action.';
    if (error.code === '22001') return 'Input value too long. Please shorten your input.';

    return 'An unexpected error occurred. Please try again later.';
  }


  async uploadFile(
    file: File,
    bucketName: 'profile-pictures' | 'equipment-images' | 'equipment-brochures',
    skipAuthCheck: boolean = false
  ): Promise<string> {
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      throw new Error(`File too large (${file.size} bytes). Max allowed: 50MB.`);
    }

    const filePath = `${Date.now()}-${file.name}`; // Unique filename
    console.log(`🔄 Uploading File: ${file.name} | Path: ${filePath} | Bucket: ${bucketName}`);
    console.log(`📁 File size: ${file.size} bytes | Type: ${file.type}`);

    try {
      // Check authentication first, unless skipAuthCheck is true
      if (!skipAuthCheck) {
        const { data: { session }, error: sessionError } = await this.supabase.auth.getSession();
        if (!session) {
          console.log('❌ No valid session found');
          throw new Error('Authentication required. Please log in again.');
        }
        console.log('✅ User is authenticated');
      } else {
        console.log('⚠️ Skipping authentication check for upload (Add Equipment modal)');
      }

      // Attempt the upload
      const { data, error } = await this.supabase.storage
        .from(bucketName)
        .upload(filePath, file, {
          upsert: false,
          cacheControl: '3600'
        });

      if (error) {
        console.error(`❌ File upload failed to ${bucketName}:`, error);
        console.error('Error details:', {
          message: error.message,
          name: error.name
        });

        // Check if it's an authentication error
        if (error.message.includes('JWT') || error.message.includes('authentication') || error.message.includes('unauthorized') || error.message.includes('401')) {
          throw new Error('Authentication required. Please log in again.');
        }

        // Check if it's a bucket access error
        if (error.message.includes('bucket') || error.message.includes('not found')) {
          throw new Error(`Storage bucket '${bucketName}' is not accessible. Please check your permissions.`);
        }

        throw new Error(`Failed to upload file to ${bucketName}: ${error.message}`);
      }

      console.log(`✅ File uploaded successfully to ${bucketName}`);

      // Get the public URL
      const { data: publicUrlData } = this.supabase.storage
        .from(bucketName)
        .getPublicUrl(filePath);

      if (!publicUrlData || !publicUrlData.publicUrl) {
        console.error(`❌ Failed to get public URL for uploaded file in ${bucketName}.`);
        throw new Error(`Failed to get public URL for file in ${bucketName}.`);
      }

      console.log(`✅ File uploaded successfully to ${bucketName}: ${publicUrlData.publicUrl}`);
      return publicUrlData.publicUrl;
    } catch (error: any) {
      console.error(`❌ Error in uploadFile:`, error);

      // If it's an authentication error, re-throw with clear message
      if (error.message && (error.message.includes('Authentication required') || error.message.includes('JWT') || error.message.includes('unauthorized'))) {
        throw new Error('Authentication required. Please log in again.');
      }

      throw error;
    }
  }


  async softDeleteEquipment(equipmentId: string, reason: string): Promise<boolean> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/equipment/${equipmentId}/trash`, { reason }).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error moving equipment to trash (backend):', error);
      return false;
    }
  }

  // 🔹 Insert into `equipment_images` table
  async addEquipmentImage(equipmentId: string, imageUrl: string) {
    const { data, error } = await this.supabase
      .from('equipment_images')
      .insert([{ equipment_id: equipmentId, image_url: imageUrl }]);

    if (error) {
      console.error('❌ Error inserting equipment image:', error);
      return null;
    }

    return data;
  }

  // 🔹 Insert into `equipment_repair_logs` table
  async addRepairLog(equipmentId: string, repairDetails: string): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/equipment/${equipmentId}/repair-logs`, { repairDetails }).toPromise();
      return response.repairLog || null;
    } catch (error) {
      console.error('❌ Error adding repair log (backend):', error);
      return null;
    }
  }

 async addEquipment(equipmentData: any): Promise<any> {
    try {
      console.log('📦 Sending equipment data to backend:', JSON.stringify(equipmentData, null, 2));
      const response: any = await this.http.post(`${this.apiUrl}/equipment`, equipmentData).toPromise();
      console.log('✅ Equipment added successfully:', response);
      return response.equipment || null;
    } catch (error: any) {
      console.error('❌ Error adding equipment (backend):', error);
      console.error('❌ Error details:', {
        status: error.status,
        statusText: error.statusText,
        error: error.error,
        message: error.message
      });
      
      // Throw a more descriptive error
      const errorMessage = error.error?.error || error.error?.message || error.message || 'Failed to add equipment';
      throw new Error(errorMessage);
    }
  }

  async addInhouseEquipment(equipment: any): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/inhouse-equipment`, equipment).toPromise();
      return response.equipment || null;
    } catch (error) {
      console.error('❌ Error adding inhouse equipment (backend):', error);
      return null;
    }
  }


  // In supabase.service.ts
async getEquipmentList(): Promise<any[]> {
  try {
    const response: any = await this.http.get(`${this.apiUrl}/equipment-list`).toPromise();
    return response.equipment || [];
  } catch (error) {
    console.error('❌ Error fetching equipment list from backend:', error);
    return [];
  }
}

  async addPCPart(pcPart: any) {
    const { data, error } = await this.supabase
      .from('pc_parts')
      .insert([
        {
      category: pcPart.category,
      name: pcPart.name,
      model: pcPart.model,
      brand: pcPart.brand,
      supplier: pcPart.supplier,
      cost: pcPart.cost,
      quantity: pcPart.quantity,
      images: pcPart.images, // Array of image URLs
        },
      ]);

    if (error) {
      console.error('Error inserting PC part:', error);
      throw new Error('Error inserting PC part');
    }

    return data;
  }

  async getTrashedEquipment(): Promise<any[]> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/trashed-equipment`).toPromise();
      return response.trashed || [];
    } catch (error) {
      console.error('❌ Error fetching trashed equipment from backend:', error);
      return [];
    }
  }

  async restoreEquipment(equipmentId: string): Promise<boolean> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/equipment/${equipmentId}/restore`, {}).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error restoring equipment (backend):', error);
      return false;
    }
  }

  async permanentlyDeleteEquipment(equipmentId: string): Promise<boolean> {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/equipment/${equipmentId}`).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error permanently deleting equipment (backend):', error);
      return false;
    }
  }



async getEquipmentDetails(name: string, model: string, brand: string) {
  const { data, error } = await this.supabase
    .from('equipments')
    .select('*')
    .eq('name', name)
    .eq('model', model)
    .eq('brand', brand);

  if (error) {
    console.error('❌ Error fetching equipment details:', error);
    return [];
  }

  return data;
}

async getEquipmentDetailsById(id: string): Promise<any> {
  try {
          const response: any = await this.http.get(`${this.apiUrl}/equipment/${id}`).toPromise();
    return response.equipment || null;
  } catch (error) {
    console.error('❌ Error fetching equipment details by ID (backend):', error);
    return null;
  }
}


async deleteEquipment(equipmentId: string): Promise<{ data: any; error: any }> {
  console.log(`🗑 Moving equipment to trash: ${equipmentId}`);

  // ✅ Fetch equipment details before deletion
  const { data: equipment, error: fetchError } = await this.supabase
    .from('equipments')
    .select('name')
    .eq('id', equipmentId)
    .single();

  if (fetchError || !equipment) {
    console.error(`❌ Equipment with ID ${equipmentId} not found.`);
    return { data: null, error: 'Equipment not found' };
  }

  // ✅ Mark as deleted (set `deleted_at` timestamp)
  const { data, error } = await this.supabase
    .from('equipments')
    .update({ deleted_at: new Date().toISOString() }) // 🕒 Set deleted_at timestamp
    .eq('id', equipmentId)
    .select()
    .single();

  if (error) {
    console.error('❌ Error moving equipment to trash:', error);
    return { data, error };
  }

  console.log(`✅ Equipment moved to trash: ${equipmentId}`);

  // ✅ Log Activity with the correct equipment name
  await this.logActivity('delete', equipmentId, `Equipment "${equipment.name}" was moved to the trash.`);

  return { data, error };
}

async addCostHistory(equipmentId: string, costEntry: {
  supplier_cost: number;
  srp: number;
  date_updated: string;
  entry_type?: string;
  supplier?: string;
}) {
  console.log(`🔄 Attempting to add cost history for Equipment ID: ${equipmentId}`);

  if (!equipmentId || equipmentId === "NULL") {
    console.error("❌ ERROR: Cannot insert cost history because Equipment ID is NULL!");
    return;
  }

  // Check if an initial entry already exists
  const { data: existingInitial, error: fetchError } = await this.supabase
    .from('equipment_cost_history')
    .select('id')
    .eq('equipment_id', equipmentId)
    .eq('entry_type', 'initial')
    .single();

  if (fetchError && !fetchError.message.includes('No rows found')) {
    console.error("❌ Error fetching initial cost entry:", fetchError);
  }

  if (!existingInitial) {
    console.log("🆕 No initial cost entry found, inserting it now...");
    costEntry.entry_type = 'initial';
  } else {
    costEntry.entry_type = costEntry.entry_type || 'edited';
  }

  console.log("📥 Final Cost Entry to be Inserted:", JSON.stringify(costEntry, null, 2));

  const { data, error: insertError } = await this.supabase
    .from('equipment_cost_history')
    .insert([{
    equipment_id: equipmentId,
    supplier_cost: costEntry.supplier_cost,
    srp: costEntry.srp,
    date_updated: costEntry.date_updated,
    entry_type: costEntry.entry_type,
    supplier: costEntry.supplier || null
    }])
    .select();

  if (insertError) {
    console.error("❌ Error inserting cost history:", insertError);
    throw insertError;
  } else {
    console.log(`✅ Cost history added successfully! Type: ${costEntry.entry_type}`);
    return data;
  }
}

async getFirstCostEntry(equipmentId: string, supplier?: string) {
  console.log(`🔍 Fetching first cost entry for Equipment ID: ${equipmentId}` +
              (supplier ? ` (Supplier: ${supplier})` : ''));

  let query = this.supabase
      .from('equipment_cost_history')
      .select('*')
      .eq('equipment_id', equipmentId)
      .eq('entry_type', 'initial')
      .order('date_updated', { ascending: true })
      .limit(1);

  if (supplier) {
      query = query.eq('supplier', supplier);
  }

  const { data, error } = await query.single();

  if (error) {
      console.error("❌ Error fetching first cost entry:", error);
  } else {
      console.log("✅ First cost entry found:", data);
  }

  return { data, error };
}


  async getSuppliers(): Promise<any[]> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/suppliers`).toPromise();
      console.log('Backend /api/suppliers response:', response);
      return response.suppliers || [];
    } catch (error) {
      console.error('❌ Error fetching suppliers from backend:', error);
      return [];
    }
  }

  async updateEquipment(equipmentId: string, equipmentData: any): Promise<any> {
    // Remove updated_at if present to let backend set it
    const { updated_at, ...dataToSend } = equipmentData;
          const response: any = await this.http.put(`${this.apiUrl}/equipment/${equipmentId}`, dataToSend).toPromise();
    if (response?.error) {
      throw response.error;
    }
    return response?.equipment || null;
  }


async getEquipmentRepairLogs(equipmentId: string): Promise<any[]> {
  try {
          const response: any = await this.http.get(`${this.apiUrl}/equipment/${equipmentId}/repair-logs`).toPromise();
    return response.repairLogs || [];
  } catch (error) {
    console.error('❌ Error fetching repair logs (backend):', error);
    return [];
  }
}



async getEquipmentById(equipmentId: string) {
  try {
    console.log(`🔍 Fetching equipment details from backend API for ID: ${equipmentId}`);
    const response: any = await this.http.get(`${this.apiUrl}/equipment/${equipmentId}`).toPromise();
    
    if (response && response.equipment) {
      console.log("✅ Found equipment via backend API");
      return {
        ...response.equipment,
        source: 'equipments'
      };
    } else {
      console.error('❌ Equipment not found via backend API');
      return null;
    }
  } catch (error) {
    console.error('❌ Error fetching equipment from backend API:', error);
    return null;
  }
}

async getCostHistory(equipmentId: string) {
  try {
    console.log(`🔄 Fetching cost history for equipment: ${equipmentId}`);

    // Use backend API instead of direct Supabase calls
    const response: any = await this.http.get(`${this.apiUrl}/cost-history/${equipmentId}`).toPromise();

    if (response && response.costHistory) {
      console.log(`✅ Retrieved ${response.costHistory.length} cost history entries`);
      return response.costHistory;
    } else {
      console.warn('⚠️ No cost history data received from backend');
      return [];
    }
  } catch (error) {
    console.error('❌ Error fetching cost history from backend:', error);
    return [];
  }
}

async getUniqueSuppliersFromCostHistory(equipmentId: string) {
  const { data, error } = await this.supabase
    .from('equipment_cost_history')
    .select('supplier')
    .eq('equipment_id', equipmentId)
    .not('supplier', 'is', null)
    .order('supplier', { ascending: true });

  if (error) throw error;

  // Get unique suppliers
  const uniqueSuppliers = [...new Set(data.map(item => item.supplier))];
  return uniqueSuppliers;
}


  async getUser() {
    // Removed: direct Supabase auth call. Use backend API instead.
    return null;
  }

  async getCurrentUser(): Promise<any | null> {
    try {
      // First try to get access_token directly
      let token = localStorage.getItem('access_token');

      // If not found, try to get it from session object
      if (!token) {
        const sessionStr = localStorage.getItem('session');
        if (sessionStr) {
          try {
            const sessionObj = JSON.parse(sessionStr);
            token = sessionObj.access_token || '';
          } catch (e) {
            console.log('Failed to parse session from localStorage');
            return null;
          }
        }
      }

      if (!token) {
        console.log('No access token found');
        return null;
      }

      // The interceptor will automatically add the Authorization header
      const response: any = await this.http.get(`${this.apiUrl}/me`).toPromise();
      return response.user || null;
    } catch (error: any) {
      console.log('Authentication failed or backend not available:', error);
      return null;
    }
  }

  async getTotalEquipmentCount(): Promise<number> {
    const { count, error } = await this.supabase
      .from('equipments')
      .select('*', { count: 'exact', head: true });

    if (error) {
      console.error('❌ Error fetching total equipment count:', error);
      return 0;
    }

    return count || 0;
  }

  async getInHouseEquipment(): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('inhouse')
        .select(`
          id,
          name,
          quantity,
          images,
          serial_number,
          qr_code,
          barcode,
          date_acquired,
          product_type,
          brand,
          model,
          status,
          condition,
          inactive_reason
        `)
        .order('name', { ascending: true });

      if (error) {
        console.error('Error fetching in-house equipment:', error);
        return [];
      }
      return data || [];
    } catch (error) {
      console.error('Unexpected error fetching in-house equipment:', error);
      return [];
    }
  }


  async getRepairLogs(equipmentId: string): Promise<any[]> {
  const { data, error } = await this.supabase
    .from('repair_logs') // or whatever your repair logs table is called
    .select('*')
    .eq('equipment_id', equipmentId)
    .order('repair_date', { ascending: false });

  if (error) {
    console.error('Error fetching repair logs:', error);
    return [];
  }

  return data;
}

  async getInHouseEquipmentById(id: string): Promise<{ data: any, error: any }> {
    try {
      console.log(`🔍 Fetching inhouse equipment details from backend API for ID: ${id}`);
      const response: any = await this.http.get(`${this.apiUrl}/inhouse-equipment/${id}`).toPromise();
      
      if (response && response.equipment) {
        console.log("✅ Found inhouse equipment via backend API");
        return { data: response.equipment, error: null };
      } else {
        console.error('❌ Inhouse equipment not found via backend API');
        return { data: null, error: 'Equipment not found' };
      }
    } catch (error) {
      console.error('❌ Error fetching inhouse equipment from backend API:', error);
      return { data: null, error: error };
    }
  }

  async getForSaleEquipment(): Promise<any[]> {
    const { data, error } = await this.supabase
      .from('equipments')
      .select('*')
      .is('deleted_at', null) // Only non-deleted items
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching for-sale equipment:', error);
      return [];
    }
    return data || [];
  }

// async getPCParts() {
//   const { data, error } = await this.supabase
//     .from('equipments')
//     .select('*')
//     .eq('category', 'PC Parts'); // Assuming you have a category field

//   if (error) {
//     console.error('Error fetching PC parts:', error);
//     return null;
//   }
//   return data;
// }

  async logActivity(activityType: string, equipmentId: string, message: string) {
    const { data, error } = await this.supabase
      .from('recent_activities')
      .insert([
        {
      activity_type: activityType,
      equipment_id: equipmentId ? equipmentId : null,
      message: message,
          timestamp: new Date().toISOString(), // Current timestamp
        },
      ])
      .select(); // Select inserted data for debugging

    if (error) {
      console.error('❌ Error logging activity:', error);
    } else {
      console.log(`✅ Activity logged: ${activityType} - ${message}`, data);
    }
  }

//   async logActivity(activityType: string, equipmentId: string | null, message: string) {
//   const { data, error } = await this.supabase
//     .from('recent_activities')
//     .insert([
//       {
//         activity_type: activityType,
//         equipment_id: equipmentId,  // This can now be null
//         message: message,
//         timestamp: new Date().toISOString(),
//       },
//     ])
//     .select();

//   if (error) {
//     console.error('❌ Error logging activity:', error);
//   } else {
//     console.log(`✅ Activity logged: ${activityType} - ${message}`, data);
//   }
// }



  async getRecentActivities(): Promise<any[]> {
    const { data, error } = await this.supabase
        .from('recent_activities')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(100);

    if (error) {
        console.error('❌ Error logging activity:', error);
        return [];
    }

    if (!data || data.length === 0) {
        console.warn('⚠ No recent activities found in database.');
        return [];
    }

    const borrowActivities: any[] = [];
    const returnActivities: any[] = [];
    const groupedActivities: any[] = [];
    const projectActivities: any[] = [];
    const additionActivities: any[] = [];

    data.forEach(activity => {
    // console.log('🔍 Checking Activity:', activity.message);

          // Normalize message for comparison
          const normalizedMsg = activity.message.toLowerCase();

          // Check project activities first
          if (activity.activity_type === "project_created" || activity.activity_type === "project_deleted") {
              projectActivities.push(activity);
          }
          // Improved return activity detection
          else if (normalizedMsg.includes("return") ||
                  activity.activity_type === "equipment_returned" ||
                  activity.activity_type === "return_completed") {
              returnActivities.push(activity);
          }
          // Borrowed equipment detection
          else if (normalizedMsg.includes("borrow") ||
                  activity.activity_type === "equipment_borrowed") {
              borrowActivities.push(activity);
          }
          // Added equipment detection (keep your existing logic)
          else if (normalizedMsg.includes("added")) {
            // Improved equipment name extraction
            let quantity = 1;
            let equipmentModel = '';

            // Try multiple patterns to extract equipment info
            const patterns = [
                /Equipment "(.+?)" was added to inventory/,  // Pattern for "Equipment "X" was added"
                /Added (\d+)x? "(.+?)"/,                     // Pattern for "Added 2x "X""
                /Added "(.+?)"/,                             // Pattern for "Added "X""
                /Added (\d+) (.+?) to inventory/             // Pattern for "Added 2 X to inventory"
            ];

            let matchFound = false;
            for (const pattern of patterns) {
                const match = activity.message.match(pattern);
                if (match) {
                    if (match[2]) {
                        // Pattern with quantity and name (e.g., "Added 2x "X"")
                        quantity = parseInt(match[1]) || 1;
                        equipmentModel = match[2];
                    } else if (match[1]) {
                        // Pattern with just name (e.g., "Equipment "X" was added")
                        equipmentModel = match[1];
                    }
                    matchFound = true;
                    break;
                }
            }

            if (!matchFound) {
                // Fallback - keep original message if no pattern matches
                additionActivities.push(activity);
                return;
            }

            // Group similar additions
            const lastEntry = groupedActivities.length > 0 ? groupedActivities[groupedActivities.length - 1] : null;
            const lastTimestamp = lastEntry ? new Date(lastEntry.timestamp).getTime() : null;
            const currentTimestamp = new Date(activity.timestamp).getTime();

            if (
                lastEntry &&
                 lastEntry.equipmentModel === equipmentModel &&
                lastTimestamp &&
                currentTimestamp - lastTimestamp <= 60 * 1000
            ) {
                lastEntry.quantity += quantity;
                lastEntry.message = `${lastEntry.quantity} ${equipmentModel} ${lastEntry.quantity > 1 ? 'were' : 'was'} added to inventory.`;
                lastEntry.timestamp = activity.timestamp;
            } else {
                groupedActivities.push({
                    ...activity,
                    equipmentModel: equipmentModel,
                    quantity: quantity,
                    message: `${quantity} ${equipmentModel} ${quantity > 1 ? 'were' : 'was'} added to inventory.`
                });
            }
        } else {
            additionActivities.push(activity);
        }
    });

    // Combine all activities
    const combinedActivities = [
        ...projectActivities,
        ...borrowActivities,
        ...returnActivities,
        ...groupedActivities,
        ...additionActivities
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    console.log('✅ Final Activities:', combinedActivities);
    return combinedActivities;
}


async getAvailableEquipment(): Promise<any[]> {
  const { data, error } = await this.supabase
    .from('inhouse') // Changed from 'equipments' to 'inhouse'
    .select(`
      id,
      name,
      quantity,
      images,
      serial_number,
      qr_code,
      barcode,
      date_acquired,
      product_type
    `)
    .gt('quantity', 0)
    .is('deleted_at', null);

  if (error) {
    console.error('Error fetching available inhouse equipment:', error);
    throw error;
  }

  console.log('Fetched inhouse equipment:', data);
  return data?.map(item => ({
    ...item,
    // Map to expected structure if needed
    quantity_available: item.quantity, // Alias if your components expect this
    image_urls: item.images || [] // Transform array if needed
  })) || [];
}

// supabase.service.ts
// supabase.service.ts
async updateEquipmentStock(id: string, newStock: number): Promise<void> {
  // Remove invalid characters from UUID
  const cleanId = id.replace(/[^0-9a-fA-F-]/g, '');

  const { error } = await this.supabase
    .from('equipment')
    .update({ stock: newStock })
    .eq('id', cleanId);

  if (error) throw error;
}


  // async createBorrowRequest(requestData: any): Promise<any> {
  //   const { data, error } = await this.supabase
  //     .from('borrow_requests')
  //     .insert([requestData])
  //     .select(); // Return the inserted record

  //   if (error) throw error;
  //   return data[0];
  // }

  // async insertBorrowRequestEquipment(data: any[]): Promise<void> {
  //   const { error } = await this.supabase
  //     .from('borrow_request_equipment')
  //     .insert(data);

  //   if (error) {
  //     throw error;
  //   }
  // }



  async updateBorrowRequestStatus(requestId: string, status: string, notes?: string): Promise<any> {
    const { data, error } = await this.supabase
      .from('borrow_requests')
      .update({ status, admin_notes: notes })
      .eq('id', requestId)
      .select();
    if (error) throw error;
    return data[0];
  }


  async updateEquipmentQuantity(equipmentId: string, newQuantity: number): Promise<{ success: boolean, updatedQuantity: number }> {
    try {
        // Validate UUID format
        if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(equipmentId)) {
            console.error('❌ Invalid UUID format:', equipmentId);
            return { success: false, updatedQuantity: 0 };
        }

        console.log(`🔄 Updating equipment ID: ${equipmentId} to quantity: ${newQuantity}`);

        // Update to use 'inhouse' table instead of 'equipments'
        const { data, error } = await this.supabase
            .from('inhouse')
            .update({
            quantity: newQuantity,
            status: newQuantity <= 0 ? 'Out of Stock' : 'Available'
            })
            .eq('id', equipmentId)
            .select('quantity, status')
            .single();

        if (error) {
            console.error('❌ Supabase Error:', error.message);
            return { success: false, updatedQuantity: 0 };
        }

        if (!data) {
            console.error('❌ Equipment not found:', equipmentId);
            return { success: false, updatedQuantity: 0 };
        }

        console.log('✅ Update successful. New quantity:', data.quantity);
        return { success: true, updatedQuantity: data.quantity };

    } catch (error) {
        console.error('❌ Critical Error:', error);
        return { success: false, updatedQuantity: 0 };
    }
}

async decrementEquipmentQuantity(equipmentId: string): Promise<void> {
    try {
        // Validate UUID format
        if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(equipmentId)) {
            throw new Error('Invalid UUID format');
        }

        console.log(`🔄 Decrementing quantity for equipment ID: ${equipmentId}`);

        // First check if the equipment exists in 'inhouse' table
        const { data: inhouseData, error: inhouseError } = await this.supabase
            .from('inhouse')
            .select('quantity')
            .eq('id', equipmentId)
            .single();

        if (!inhouseError && inhouseData) {
            // Update inhouse table with quantity, status, and condition
            const updatedQuantity = Math.max(0, inhouseData.quantity - 1);
            const { error: updateError } = await this.supabase
                .from('inhouse')
                .update({
                    quantity: updatedQuantity,
                    status: updatedQuantity > 0 ? 'Available' : 'Borrowed',
                    condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
                })
                .eq('id', equipmentId);

            if (updateError) throw updateError;
            console.log(`✅ Inhouse equipment updated. New quantity: ${updatedQuantity}, Status: ${updatedQuantity > 0 ? 'Available' : 'Borrowed'}`);
            return;
        }

        // Fallback to check equipments table if not found in inhouse
        console.log('⚠ Equipment not found in inhouse table, checking equipments table...');
        const { data: equipmentsData, error: equipmentsError } = await this.supabase
            .from('equipments')
            .select('quantity')
            .eq('id', equipmentId)
            .single();

        if (equipmentsError || !equipmentsData) {
            throw new Error('Equipment not found in either inhouse or equipments table');
        }

        const updatedQuantity = Math.max(0, equipmentsData.quantity - 1);
        const { error: updateError } = await this.supabase
            .from('equipments')
            .update({
                quantity: updatedQuantity,
                status: updatedQuantity > 0 ? 'Available' : 'Borrowed'
            })
            .eq('id', equipmentId);

        if (updateError) throw updateError;
        console.log(`✅ Equipment updated in fallback table. New quantity: ${updatedQuantity}, Status: ${updatedQuantity > 0 ? 'Available' : 'Borrowed'}`);

    } catch (error) {
        console.error('❌ Error in decrementEquipmentQuantity:', error instanceof Error ? error.message : 'Unknown error');
        throw error;
    }
}
  // async updateEquipmentQuantity(equipmentId: string, newQuantity: number): Promise<{ success: boolean, updatedQuantity: number }> {
  //   try {
  //     // Validate UUID format
  //     if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(equipmentId)) {
  //       console.error('❌ Invalid UUID format:', equipmentId);
  //       return { success: false, updatedQuantity: 0 };
  //     }

  //     console.log(`🔄 Updating equipment ID: ${equipmentId} to quantity: ${newQuantity}`);

  //     const { data, error } = await this.supabase
  //       .from('equipments')
  //       .update({ quantity: newQuantity })
  //       .eq('id', equipmentId)
  //       .select('quantity')
  //       .single();

  //     if (error) {
  //       console.error('❌ Supabase Error:', error.message);
  //       return { success: false, updatedQuantity: 0 };
  //     }

  //     if (!data) {
  //       console.error('❌ Equipment not found:', equipmentId);
  //       return { success: false, updatedQuantity: 0 };
  //     }

  //     console.log('✅ Update successful. New quantity:', data.quantity);
  //     return { success: true, updatedQuantity: data.quantity };

  //   } catch (error) {
  //     console.error('❌ Critical Error:', error);
  //     return { success: false, updatedQuantity: 0 };
  //   }
  // }

// async decrementEquipmentQuantity(equipmentId: string): Promise<void> {
//   // Option 1: Simple decrement
//   const { error } = await this.supabase
//     .from('inhouse')
//     .update({ quantity: this.supabase.rpc('decrement', { val: 1 }) })
//     .eq('id', equipmentId);

//   // Option 2: Using a stored procedure (if you have one for inhouse)
//   // const { error } = await this.supabase.rpc('decrement_inhouse_quantity', {
//   //   equipment_id: equipmentId,
//   //   amount: 1
//   // });

//   if (error) {
//     console.error('Error decrementing inhouse equipment quantity:', error);
//     throw error;
//   }

//   console.log(`✅ Successfully decremented quantity for inhouse ID: ${equipmentId}`);
// }
  // async decrementEquipmentQuantity(requestId: string): Promise<void> {
  //   const { data, error } = await this.supabase.rpc('decrement_equipment_quantity', {
  //     request_id: requestId,  // Ensure this is a valid UUID string
  //     amount: 1  // Default amount to decrement by
  //   });

  //   if (error) {
  //     console.error('Error decrementing equipment quantity:', error);
  //     throw error;
  //   }

  //   console.log(`✅ Successfully decremented quantity for request ID: ${requestId}`);
  // }


  async decrementEquipmentQuantityProject(equipmentId: string, quantity: number): Promise<void> {
    const { data, error } = await this.supabase.rpc('decrement_equipment_quantity', {
      request_id: equipmentId,
      amount: quantity

    });

    if (error) {
      console.error('Error decrementing equipment quantity:', error);
      throw error;
    }

    console.log(`✅ Successfully decremented quantity (${quantity}) for equipment ID: ${equipmentId}`);

  }

  async getPendingRequestsCount(): Promise<number> {
    const { count, error } = await this.supabase
      .from('project_material_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'Pending');

    if (error) {
      console.error('❌ Error fetching pending requests count:', error);
      return 0;
    }

    return count || 0;
  }


  async getGroupedEquipmentList() {
    const { data, error } = await this.supabase
      .from('equipments')
      .select('*');

    if (error) {
      console.error('❌ Error fetching equipment:', error);
      return [];
    }

    // ✅ Group equipment by Name, Model, and Brand
    const groupedData = data.reduce((acc, item) => {
      const key = `${item.name}-${item.model}-${item.brand}`;
      if (!acc[key]) {
        acc[key] = { ...item, quantity: 1 };
      } else {
        acc[key].quantity++;
      }
      return acc;
    }, {});

    return Object.values(groupedData);
  }

  async getEquipmentMovements(equipmentId?: string) {
    console.log(`🛠 Fetching movements for ${equipmentId ? "Equipment ID: " + equipmentId : "ALL Equipment"}`);

    // 🔄 Fetch all movements (both project usage & borrowed), including "returned" logs
    let query = this.supabase
      .from('equipment_movements')
      .select(`
        id,
        movement_date,
        project_id,
        borrow_request_id,
        movement_type,
        inhouse_equipment_id
      `)
      .order('movement_date', { ascending: false });

    if (equipmentId) {
    query = query.eq('inhouse_equipment_id', equipmentId);
    }


    const { data: movementsData, error: movementsError } = await query;

    if (movementsError) {
        console.error("❌ Error fetching equipment movements:", movementsError);
        return [];
    }

    if (!movementsData || movementsData.length === 0) {
        console.warn(`⚠ No movements found for ${equipmentId ? "Equipment ID: " + equipmentId : "ALL Equipment"}`);
        return [];
    }

    console.log("📌 Raw Equipment Movements Data:", movementsData);

    // 🔄 Fetch related data in bulk (including deleted project references)
    const projectIds = movementsData.map(m => m.project_id).filter(id => id !== null);
    const borrowRequestIds = movementsData.map(m => m.borrow_request_id).filter(id => id !== null);

    // ✅ Fetch project details (even for deleted projects, use a LEFT JOIN-like approach)
    const { data: projectData, error: projectError } = projectIds.length
      ? await this.supabase.from('projects').select('id, name').in('id', projectIds)
      : { data: [], error: null };
    if (projectError) console.error("❌ Error fetching project details:", projectError);

    // ✅ Fetch borrow request details
    const { data: borrowRequestData, error: borrowError } = borrowRequestIds.length
      ? await this.supabase.from('borrow_requests').select('id, borrower_name').in('id', borrowRequestIds)
      : { data: [], error: null };
    if (borrowError) console.error("❌ Error fetching borrow requests:", borrowError);

    // ✅ Fetch borrowed quantity
    const { data: borrowQuantities, error: borrowQuantityError } = borrowRequestIds.length
      ? await this.supabase
          .from('borrow_request_equipment')
          .select('borrow_request_id, inhouse_equipment_id, quantity')
          .in('borrow_request_id', borrowRequestIds)
      : { data: [], error: null };
    if (borrowQuantityError) console.error("❌ Error fetching borrowed quantities:", borrowQuantityError);

    // ✅ Fetch project materials data (even for deleted projects)
    const { data: projectMaterialsData, error: projectMaterialError } = projectIds.length
      ? await this.supabase
          .from('project_materials')
          .select('project_id, equipment_id, quantity')
          .in('project_id', projectIds)
      : { data: [], error: null };
    if (projectMaterialError) console.error("❌ Error fetching project materials:", projectMaterialError);

    // ✅ Process movements
    const movements = movementsData.map(movement => {
        // Find project name or show "Deleted Project" if not found
        const project = projectData ? projectData.find(p => p.id === movement.project_id) : null;
        const projectName = project ? project.name : (movement.project_id ? "Deleted Project" : "N/A");

        // Find borrower details
        const borrowRequest = borrowRequestData ? borrowRequestData.find(b => b.id === movement.borrow_request_id) : null;
        const borrowerName = borrowRequest ? borrowRequest.borrower_name : "N/A";

        // Find used quantity (if applicable)
        const usedQuantity = projectMaterialsData?.find(pm => pm.project_id === movement.project_id)?.quantity || 0;
        const borrowedEntry = borrowQuantities?.find(bq => bq.borrow_request_id === movement.borrow_request_id);
        const borrowedQuantity = borrowedEntry ? borrowedEntry.quantity : 0;

        // 🔹 Determine movement status
        let movementStatus = "Available";
        if (movement.movement_type === "in use") movementStatus = "In Use";
        else if (movement.movement_type === "borrowed") movementStatus = "Borrowed";
        else if (movement.movement_type === "returned") movementStatus = "Returned";

        return {
            equipment_id: movement.inhouse_equipment_id,
            movement_date: movement.movement_date ? new Date(movement.movement_date).toISOString() : null,
            movement_type: movement.movement_type,
            status: movementStatus, // ✅ Status is now always preserved
            project_name: projectName, // ✅ Show "Deleted Project" if project is missing
            borrower_name: borrowerName,
            used_quantity: usedQuantity,
            borrowed_quantity: borrowedQuantity,
        };
    });

    console.log("✅ Final Equipment Movements Data:", movements);
    return movements;
}




  async getEquipmentByNameModelBrand(name: string, model: string, brand: string): Promise<any> {
    const { data, error } = await this.supabase
      .from('equipments')
      .select()
      .eq('name', name)
      .eq('model', model)
      .eq('brand', brand);

    if (error) {
      console.error('Error fetching equipment:', error);
      return null;
    }

    return data[0] || null;
  }

  // In supabase.service.ts
async getProjectMaterialsByEquipment(equipmentId: string) {
  const { data, error } = await this.supabase
    .from('project_materials')
    .select('quantity, equipment_id')
    .eq('equipment_id', equipmentId);

  if (error) {
    console.error('Error fetching project materials:', error);
  }
  return { data, error };
}

async getUserProfile(userId: string): Promise<any> {
  const { data, error } = await this.supabase
    .from('users')  // Access the 'users' table
    .select('first_name, last_name, email, usertype, profile_image')  // ✅ Added 'profile_image'
    .eq('id', userId)  // Match the current user's ID
    .single();  // Return a single record

  if (error) {
    console.error('❌ Error fetching user profile:', error);
    return null;
  }

  console.log('✅ Fetched User Profile:', data);
  return data;
}


// Supplier CRUD functionalities


async getBorrowedEquipmentCount(): Promise<number> {
  // ✅ Step 1: Get active borrow request IDs
  const { data: activeRequests, error: requestError } = await this.supabase
    .from('borrow_requests')
    .select('id')
    .eq('status', 'borrowed'); // ✅ Only fetch active borrow requests

  if (requestError) {
    console.error('❌ Error fetching active borrow requests:', requestError);
    return 0;
  }

  if (!activeRequests || activeRequests.length === 0) {
    return 0; // ✅ If no active requests, return 0
  }

  const activeRequestIds = activeRequests.map(request => request.id);

  // ✅ Step 2: Get borrowed equipment linked to active borrow requests
  const { data, error } = await this.supabase
    .from('borrow_request_equipment') // ✅ Equipment table
    .select('quantity')
    .in('borrow_request_id', activeRequestIds); // ✅ Filter using active request IDs

  if (error) {
    console.error('❌ Error fetching borrowed equipment count:', error);
    return 0;
  }

  // ✅ Sum all borrowed quantities
  return data.reduce((total, item) => total + item.quantity, 0);
}




async getUsedInProjectsCount(): Promise<number> {
  const { data, error } = await this.supabase
    .from('project_materials') // Used in projects table
    .select('quantity');

  if (error) {
    console.error('❌ Error fetching used in projects count:', error);
    return 0;
  }

  // Sum the total quantity used in projects
  return data.reduce((total, item) => total + item.quantity, 0);
}


// async insertBorrowRequestEquipment(data: any[]): Promise<void> {
//   const { error } = await this.supabase
//     .from('borrow_request_equipment')
//     .insert(data);
//   if (error) {
//     console.error('Error inserting borrow request equipment:', error);
//     throw error;
//   }
// }
async insertBorrowRequestEquipment(data: {
  borrow_request_id: string,
  inhouse_equipment_id: string,
  quantity: number
}[]): Promise<void> {
  const { error } = await this.supabase
    .from('borrow_request_equipment')
    .insert(data);

  if (error) {
    console.error('Error inserting borrow request equipment:', {
      error,
      attemptedData: data
    });
    throw error;
  }
}



increment(value: number) {
  return { increment: value };
}

// Notification Function
async addNotification(notification: any) {
  // Convert to Philippines Time (UTC+8)
  const now = new Date();
  now.setHours(now.getHours() + 8); // Convert to UTC+8
  notification.created_at = now.toISOString(); // Store it properly

  try {
    // ✅ Final check to prevent duplicate notifications
    const exists = await this.checkExistingNotification(notification.message, new Date(notification.created_at));

    if (exists) {
      console.log("⏳ Duplicate notification detected. Skipping insert.");
      return;
    }

    // ✅ If not, proceed with inserting the new notification
    const { data, error } = await this.supabase.from('notifications').insert([notification]);

    if (error) {
      throw error; // Throw any unexpected errors
    }

    console.log('✅ Notification added:', data);
  } catch (err) {
    console.error('❌ Error adding notification:', err);
  }
}

async getNotifications() {
  const { data, error } = await this.supabase.from('notifications').select('*').order('created_at', { ascending: false });

  if (error) {
    console.error('❌ Error fetching notifications:', error);
    return [];
  }
  return data;
}

async getUnreadNotificationCount(): Promise<number> {
  const { count, error } = await this.supabase
    .from('notifications')
    .select('id', { count: 'exact' })
    .eq('status', 'unread');

  if (error) {
    console.error('Error fetching unread notification count:', error);
    return 0;
  }

  console.log("📌 Unread Notification Count:", count);
  return count || 0;
}

async markNotificationsAsRead(): Promise<void> {
  const { error } = await this.supabase
    .from('notifications')
    .update({ status: 'read' })
    .eq('status', 'unread');

  if (error) {
    console.error('Error marking notifications as read:', error);
  } else {
    console.log("✅ Notifications marked as read");
  }
}

async checkExistingNotification(equipmentName: string, notificationDate: Date): Promise<boolean> {
  // 🔹 Get start & end of the current week (Monday to Sunday)
  const startOfWeek = new Date(notificationDate);
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay() + 1); // Move to Monday
  startOfWeek.setHours(0, 0, 0, 0); // Reset time to midnight

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(endOfWeek.getDate() + 6); // Move to Sunday
  endOfWeek.setHours(23, 59, 59, 999); // End of day

  console.log(`🔎 Checking for existing notifications from ${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`);

  const { data, error } = await this.supabase
    .from('notifications')
    .select('id')
    .eq('status', 'unread')
    .ilike('message', `%Equipment "${equipmentName}"%`) // ✅ Match any notification for this equipment
    .gte('created_at', startOfWeek.toISOString()) // Start of the week
    .lte('created_at', endOfWeek.toISOString()); // End of the week

  if (error) {
    console.error('❌ Error checking notifications:', error);
    return false;
  }

  console.log(`🔍 Found ${data.length} existing notifications this week.`);
  return data.length > 0; // ✅ Returns true if a notification exists
}

async checkScheduledNotification(equipmentName: string, notificationDate: Date): Promise<boolean> {
  const { data, error } = await this.supabase
    .from('notifications')
    .select('id')
    .eq('status', 'pending') // ✅ Check only "pending" notifications
    .eq('scheduled_for', notificationDate.toISOString()); // ✅ Check exact future date

  if (error) {
    console.error('❌ Error checking scheduled notifications:', error);
    return false;
  }

  return data.length > 0; // ✅ If data exists, a notification is already scheduled
}

async sendScheduledNotifications() {
  const today = new Date();
  today.setHours(today.getHours() + 8); // ✅ Convert system time to UTC+8
  today.setHours(0, 0, 0, 0); // ✅ Ensure time is set to midnight

  const { data, error } = await this.supabase
    .from('notifications')
    .select('*')
    .eq('status', 'pending') // ✅ Only fetch pending notifications
    .eq('scheduled_for', today.toISOString()); // ✅ Compare with Philippine Time (UTC+8)

  if (error) {
    console.error('❌ Error fetching scheduled notifications:', error);
    return;
  }

  for (const notification of data) {
    // ✅ Mark the notification as "sent"
    await this.supabase.from('notifications').update({ status: 'sent' }).match({ id: notification.id });

    // ✅ Send the notification (you can customize this)
    console.log("📢 Sending Notification at Philippine Time:", notification.message);
  }
}

// async scheduleNotification(notification: any): Promise<void> {
//   try {
//     const scheduledDate = new Date(notification.scheduled_for);
//     scheduledDate.setHours(scheduledDate.getHours() + 8); // ✅ Adjust to UTC+8
//       .from('notifications')
//       .update({ isRead: true })
//       .eq('id', notificationId);

//     if (error) throw error;

//     console.log(`✅ Notification ${notificationId} marked as read.`);

//   } catch (error) {
//     console.error('❌ Error marking notification as read:', error);
//   }
// }

async scheduleNotification(notification: any): Promise<void> {
  try {
    const scheduledDate = new Date(notification.scheduled_for);
    scheduledDate.setHours(scheduledDate.getHours() + 8); // ✅ Adjust to UTC+8

    notification.scheduled_for = scheduledDate.toISOString(); // ✅ Store the correct timestamp
    notification.status = 'unread'; // Ensure status is 'unread'

    const { data, error } = await this.supabase
      .from('notifications')
      .insert([notification]);

    if (error) {
      throw error;
    }

    console.log("✅ Notification scheduled at Philippine Time (UTC+8):", notification.scheduled_for);
    console.log("🔔 Notification status:", notification.status);
  } catch (err) {
    console.error("❌ Error scheduling notification:", err);
  }
}

async getEquipmentIdByName(equipmentName: string): Promise<string | null> {
  try {
    console.log(`🔍 Searching for equipment name: ${equipmentName}`);

    const { data, error } = await this.supabase
      .from('equipments') // ✅ Correct table name
      .select('id, name') // ✅ Fetch 'id' & 'name' for debugging
      .ilike('name', `%${equipmentName}%`); // ✅ Case-insensitive search

    if (error) {
      console.error('❌ Supabase Query Error:', error);
      return null;
    }

    console.log(`📊 Query Results:`, data); // ✅ Debugging log

    if (!data || data.length === 0) {
      console.warn(`⚠ No matching equipment found for: "${equipmentName}"`);
      return null;
    }

    return data[0].id; // ✅ Return the first matched ID
  } catch (err) {
    console.error('❌ Error in getEquipmentIdByName:', err);
    return null;
  }
}
// End of Notification Function

async insertEquipmentMovement(movementData: EquipmentMovement): Promise<void> {
  try {
    console.log('🔄 Inserting equipment movement via backend API:', movementData);

          const response: any = await this.http.post(`${this.apiUrl}/equipment-movements`, {
      inhouse_equipment_id: movementData.inhouse_equipment_id,
      movement_type: movementData.movement_type,
      borrow_request_id: movementData.borrow_request_id,
      project_id: movementData.project_id,
      movement_date: movementData.movement_date,
      employee_id: movementData.employee_id,
      status: movementData.status
    }).toPromise();

    if (response && response.movement) {
      console.log('✅ Equipment movement recorded via backend:', response.movement);
    } else {
      throw new Error('No movement data returned from backend');
    }
  } catch (error) {
    console.error('❌ Error inserting equipment movement via backend:', error);
    throw error; // Re-throw to allow calling code to handle
  }
}

async incrementEquipmentQuantity(equipmentId: string, quantity: number = 1): Promise<void> {
  try {
    // First check if the equipment exists in 'inhouse' table
    const { data: inhouseData, error: inhouseError } = await this.supabase
      .from('inhouse')
      .select('quantity')
      .eq('id', equipmentId)
      .single();

    if (!inhouseError && inhouseData) {
      // Update inhouse table with quantity, status, and condition
      const updatedQuantity = inhouseData.quantity + quantity;
      const { error: updateError } = await this.supabase
        .from('inhouse')
        .update({
          quantity: updatedQuantity,
          status: updatedQuantity > 0 ? 'Available' : 'Out of Stock',
          condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
        })
        .eq('id', equipmentId);

      if (updateError) throw updateError;
      console.log(`✅ Inhouse equipment updated. New quantity: ${updatedQuantity}, Status: ${updatedQuantity > 0 ? 'Available' : 'Out of Stock'}`);
      return;
    }

    // Fallback to check equipments table if not found in inhouse
    console.log('⚠ Equipment not found in inhouse table, checking equipments table...');
    const { data: equipmentsData, error: equipmentsError } = await this.supabase
      .from('equipments')
      .select('quantity')
      .eq('id', equipmentId)
      .single();

    if (equipmentsError || !equipmentsData) {
      throw new Error('Equipment not found in either inhouse or equipments table');
    }

    const updatedQuantity = equipmentsData.quantity + quantity;
    const { error: updateError } = await this.supabase
      .from('equipments')
      .update({
        quantity: updatedQuantity,
        status: updatedQuantity > 0 ? 'Available' : 'Out of Stock'
      })
      .eq('id', equipmentId);

    if (updateError) throw updateError;
    console.log(`✅ Equipment updated in fallback table. New quantity: ${updatedQuantity}, Status: ${updatedQuantity > 0 ? 'Available' : 'Out of Stock'}`);

  } catch (error) {
    console.error('❌ Error incrementing equipment quantity:', error);
    throw error;
  }
}


// async incrementEquipmentQuantity(equipmentId: string, quantity: number): Promise<void> {
//   try {
//     const { data, error } = await this.supabase
//       .from('equipments')
//       .select('quantity')
//       .eq('id', equipmentId)
//       .single();

//     if (error || !data) {
//       throw new Error('Equipment not found or failed to fetch.');
//     }

//     const updatedQuantity = data.quantity + quantity;

//     const { error: updateError } = await this.supabase
//       .from('equipments')
//       .update({ quantity: updatedQuantity })
//       .eq('id', equipmentId);

//     if (updateError) {
//       throw updateError;
//     }

//     console.log(`✅ Equipment quantity updated. New quantity: ${updatedQuantity}`);
//   } catch (error) {
//     console.error('❌ Error incrementing equipment quantity:', error);
//   }
// }

async getProjectDetails(projectId: string | null) {
  try {
    if (!projectId) {
      console.warn('⚠ No project ID provided. Skipping fetch.');
      return null;
    }

    const { data, error } = await this.supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('❌ Error fetching project details:', error);
    return null;
  }
}

async getAssignedEquipment(): Promise<any[]> {
  try {
    const { data, error } = await this.supabase
      .from('borrow_request_equipment')
      .select('id, quantity, equipment_id, inhouse_id') // Include both possible column names
      .neq('status', 'returned');

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching assigned equipment:', error);
    return [];
  }
}

async updateUserProfile(
  userId: string,
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null,
  profileImage?: string | null
) {
  const updates: { [key: string]: any } = {};

  if (firstName !== undefined && firstName !== null) {
    updates['first_name'] = firstName;
  }
  if (lastName !== undefined && lastName !== null) {
    updates['last_name'] = lastName;
  }
  if (email !== undefined && email !== null) {
    updates['email'] = email;
  }
  if (profileImage !== undefined && profileImage !== null) {
    updates['profile_image'] = profileImage; // Ensure this matches the column name in the database
  }

  console.log("Updating user profile with:", updates); // Log the updates

  const { data, error } = await this.supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select(); // Add .select() to return the updated record

    if (error) {
    console.error("Error updating profile:", error);
    throw error;
  }

  console.log("Updated user profile:", data); // Log the updated data
  return { message: "Profile updated successfully!" };
}


async getEquipmentByName(name: string) {
  console.log("Fetching equipment from Supabase with name:", name);

  const { data, error } = await this.supabase
      .from('equipments')
      .select('*')
      .ilike('name', name); // Fetch all records matching the name

  if (error) {
      console.error("Error fetching equipment by name:", error);
      return [];
  }

  console.log("Fetched Equipment Data:", data);

  // Duplicate each item based on its `current_quantity`
  const duplicatedItems = data.flatMap(item =>
      Array(item.current_quantity).fill(item)
  );

  return duplicatedItems;
}



async borrowEquipment(equipmentId: string, userId: string, quantity: number) {
  console.log(`Borrowing Equipment: ${equipmentId}, User: ${userId}, Quantity: ${quantity}`);

  if (!userId) {
      console.error("❌ No authenticated user found.");
      return { error: "User not authenticated" };
  }

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(userId)) {
      console.error("❌ Invalid UUID format for user_id:", userId);
      return { error: "Invalid user_id format. Expected a valid UUID." };
  }

  // Insert into borrow_requests table
  const { error: insertError } = await this.supabase
      .from('borrow_requests')
      .insert([{
          user_id: userId,
          borrow_date: new Date().toISOString().split('T')[0],
          return_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Return in 7 days
          status: "pending",
          purpose: "Borrowing equipment",
          borrower_name: "John Doe",
          borrower_department: "IT Department",
      }]);

  if (insertError) {
      console.error("❌ Error inserting into borrow_requests:", insertError);
      return { error: insertError };
  }

  console.log("✅ Equipment borrowed successfully");
  return { success: true };
}

async getSupplierContactPerson(): Promise<string | null> {
  try {
    const { data, error } = await this.supabase
      .from('suppliers') // Replace with the correct table name
      .select('contact_person')
      .order('created_at', { ascending: false }) // Modify if needed
      .limit(1)
      .single();

    if (error) {
      console.error('Error fetching supplier contact person:', error);
      return null;
    }

    return data?.contact_person || null;
  } catch (err) {
    console.error('Unexpected error fetching supplier contact person:', err);
    return null;
  }
}

// end of edit user
async updateEquipmentStatus(equipmentId: string, status: string): Promise<void> {
  try {
    const { error } = await this.supabase
      .from('inhouse')  // Changed from inhouse_equipment to inhouse
      .update({ status })
      .eq('id', equipmentId);

    if (error) {
      console.error('Full error details:', error);
      throw new Error(`Failed to update status: ${error.message}`);
    }
  } catch (error) {
    console.error('Detailed update error:', error);
    throw error;
  }
}

async getBorrowedEquipment() {
  const { data, error } = await this.supabase
    .from('equipment_movements')
    .select('*')
    .eq('status', 'borrowed');

  if (error) {
    console.error('Error fetching borrowed equipment:', error);
    return [];
  }
  return data || [];
}
// async getBorrowedEquipment() {
//   const { data, error } = await this.supabase
//     .from('equipment_movements')
//     .select(`
//       inhouse_equipment_id,
//       inhouse_equipment:inhouse_equipment_id (id, name, status)
//     `)
//     .eq('status', 'borrowed');

//   if (error) {
//     console.error('Error fetching borrowed equipment:', error);
//     return [];
//   }

//   return data || [];
// }
// async getBorrowedEquipment() {
//   const { data, error } = await this.supabase
//     .from('equipment_movements')
//     .select('inhouse_equipment_id') // ✅ Correct column name
//     .eq('status', 'borrowed');      // Only get currently borrowed items

//   if (error) {
//     console.error('❌ Error fetching borrowed equipment:', error);
//     return [];
//   }

//   return data || [];
// }

// async getBorrowedEquipment() {
//   const { data, error } = await this.supabase
//     .from('equipment_movements')
//     .select('equipment_id')
//     .eq('status', 'borrowed'); // Only get currently borrowed items

//   if (error) {
//     console.error('❌ Error fetching borrowed equipment:', error);
//     return [];
//   }

//   return data || [];
// }

// Fetch Suppliers for Equipment based on Equipment Name
async getSuppliersForEquipmentByName(equipmentModel: string) {
  // First, get all equipment IDs with this model
  const { data: equipmentList, error: equipmentError } = await this.supabase
    .from('equipments')
    .select('id')
    .eq('model', equipmentModel);
  if (equipmentError) {
    return { data: [], error: equipmentError };
  }
  const equipmentIds = (equipmentList || []).map(e => e.id);
  if (!equipmentIds.length) {
    return { data: [], error: null };
  }
  // Now, get all unique suppliers from cost history for these equipment IDs
  const { data: costHistory, error: costError } = await this.supabase
    .from('equipment_cost_history')
    .select('supplier')
    .in('equipment_id', equipmentIds);
  if (costError) {
    return { data: [], error: costError };
  }
  // Extract unique supplier names
  const uniqueSuppliers = [...new Set((costHistory || []).map(row => row.supplier).filter(Boolean))];
  // Return as array of { supplier_name }
  const result = uniqueSuppliers.map(name => ({ supplier_name: name }));
  return { data: result, error: null };
}

async getSuppliersForEquipment(equipmentId: string): Promise<{id: string, name: string}[]> {
  // Alternative approach using existing cost history data
  const { data, error } = await this.supabase
    .from('equipment_cost_history')
    .select('supplier')
    .eq('equipment_id', equipmentId);

  if (error) {
    console.error('Error fetching suppliers:', error);
    return [];
  }

  // Extract unique suppliers from cost history
  const uniqueSuppliers = [...new Set(data.filter(item => item.supplier).map(item => item.supplier))];

  return uniqueSuppliers.map(supplier => ({
    id: supplier, // Using supplier name as ID since we don't have actual IDs
    name: supplier
  }));
}

// supplier service
async validateToken(token: string): Promise<{ valid: boolean; supplier: { id: number; name: string } | null }> {
  const { data, error } = await this.supabase
    .from('suppliers')
    .select('id, name')
    .eq('access_token', token)
    .single();

  if (error || !data) {
    return { valid: false, supplier: null };
  }

  return { valid: true, supplier: data };
}

async getSupplierEquipments(supplierId: number): Promise<any[]> {
  const { data, error } = await this.supabase
    .from('equipments')
    .select('*')
    .eq('supplier_id', supplierId); // or 'supplier' if you're storing the name

  if (error) {
    console.error('Error fetching supplier equipments:', error);
    return [];
  }

  return data || [];
}

async getSupplierName(supplierId: number): Promise<string | null> {
  const { data, error } = await this.supabase
    .from('suppliers')
    .select('name')
    .eq('id', supplierId)
    .single();

  return data?.name || null;
}

//api integration//

// In supabase.service.ts
// Add to your SupabaseService

async semanticSearch(query: string, threshold = 0.3): Promise<any[]> {
  try {
    if (!this.model) {
      await this.loadModel();
    }

    console.log('🔍 Searching for:', query);

    // Convert search query to embedding
    const queryEmbedding = await this.model.embed([query.toLowerCase()]);
    const queryVector = await queryEmbedding.array();

    // Search for similar vectors
    const { data: matches, error } = await this.supabase.rpc(
      'match_equipment_embeddings',
      {
        query_embedding: queryVector[0],
        similarity_threshold: threshold,
        match_count: 20
      }
    );

    console.log('Vector matches:', matches);

    if (error) throw error;
    if (!matches || matches.length === 0) return [];

    // Get equipment IDs from matches
    interface SemanticMatch {
      id: string;
      similarity: number;
    }

    const equipmentIds: string[] = (matches as SemanticMatch[]).map((match: SemanticMatch) => match.id);

    // Fetch from equipments table
    const { data: equipment, error: equipmentError } = await this.supabase
      .from('equipments')  // Changed from 'inhouse' to 'equipments'
      .select('*')
      .in('id', equipmentIds);

    if (equipmentError) throw equipmentError;
    if (!equipment) return [];

    // Add similarity scores and sort
    return equipment
      .map(item => {
        const match: SemanticMatch | undefined = (matches as SemanticMatch[]).find((m: SemanticMatch) => m.id === item.id);
        return {
          ...item,
          similarity: match ? match.similarity : 0
        };
      })
      .sort((a, b) => b.similarity - a.similarity);

  } catch (error) {
    console.error('Search failed:', error);
    return [];
  }
}

  async loadModel() {
    if (this.model || this.isModelLoading) return;

    this.isModelLoading = true;
    try {
      await tf.ready();
      this.model = await use.load();
      console.log('✅ TensorFlow model loaded successfully');
    } catch (error) {
      console.error('❌ Failed to load TensorFlow model:', error);
    } finally {
      this.isModelLoading = false;
    }
  }

  // Add this method to your SupabaseService class
  async createUserSupplierRelationships(supplierId: number, userIds: string[]): Promise<boolean> {
    try {
      console.log(`🔄 Creating user-supplier relationships for supplier ${supplierId} with users:`, userIds);

      // Create relationship records
      const relationships = userIds.map(userId => ({
        supplier_id: supplierId,
        user_id: userId,
        created_at: new Date().toISOString()
      }));

      const { data, error } = await this.supabase
        .from('user_supplier_relationships')
        .insert(relationships)
        .select();

      if (error) {
        console.error('❌ Error creating user-supplier relationships:', error);
        throw error;
      }

      console.log(`✅ Successfully created ${relationships.length} user-supplier relationships`);
      return true;

    } catch (error) {
      console.error('❌ Failed to create user-supplier relationships:', error);
      throw error;
    }
  }

  async getUserSupplierRelationships(supplierId?: number, userId?: string): Promise<any[]> {
    try {
      let query = this.supabase
        .from('user_supplier_relationships')
        .select(`
          id,
          supplier_id,
          user_id,
          created_at,
          suppliers!inner(supplier_name, contact_person),
          users!inner(first_name, last_name, email, usertype)
        `);

      if (supplierId) {
        query = query.eq('supplier_id', supplierId);
      }

      if (userId) {
        query = query.eq('user_id', userId);
      }

      const { data, error } = await query;

      if (error) {
        console.error('❌ Error fetching user-supplier relationships:', error);
        throw error;
      }

      return data || [];

    } catch (error) {
      console.error('❌ Failed to fetch user-supplier relationships:', error);
      return [];
    }
  }

  // Add these methods to your SupabaseService class
  async getAllUsers() {
    const { data, error } = await this.supabase
      .from('users')
      .select('id, first_name, last_name, email, usertype')
      .order('first_name', { ascending: true });

    return { data, error };
  }

  async getUsers() {
    const { data, error } = await this.supabase
      .from('users')
      .select('id, first_name, last_name, email, usertype')
      .eq('usertype', 'user');

    return { data, error };
  }

  async updateUser(userId: string, firstName: string, lastName: string, email: string) {
    const { error } = await this.supabase
      .from('users')
      .update({ first_name: firstName, last_name: lastName, email })
      .eq('id', userId);

    return { error };
  }

  async insertProfile(userId: string, firstName: string, lastName: string, email: string) {
    const { error } = await this.supabase
      .from('users')
      .insert([{ id: userId, first_name: firstName, last_name: lastName, email }]);

    return { error };
  }

  async deleteUser(userId: string) {
    const { error } = await this.supabase
      .from('users')
      .delete()
      .eq('id', userId);

    return { error };
  }

  async insertSupplier(
    supplierName: string,
    contactPerson: string,
    phone: string,
    email: string,
    address: string,
    groupChatLink: string,
    facebook: string,
    viber: string,
    telegram: string,
    instagram: string,
    userId?: string
  ) {
    const { data, error } = await this.supabase
      .from('suppliers')
      .insert([{
        supplier_name: supplierName,
        contact_person: contactPerson,
        phone,
        email,
        address,
        group_chat_link: groupChatLink,
        facebook,
        viber,
        telegram,
        instagram,
        user_id: userId
      }])
      .select('id')
      .single();

    return { data, error };
  }

  async insertSupplierUser(userId: string, firstName: string, lastName: string, email: string, usertype: string) {
    const { error } = await this.supabase
      .from('users')
      .insert([{
        id: userId,
        first_name: firstName,
        last_name: lastName,
        email,
        usertype
      }]);

    return { error };
  }

  async insertSupplierToken(supplierId: number, token: string, expiresAt: string) {
    const { error } = await this.supabase
      .from('supplier_access_tokens')
      .insert([{
        supplier_id: supplierId,
        token,
        expires_at: expiresAt,
        is_used: false
      }]);

    return { error };
  }

async getImageUrl(filename: string): Promise<string> {
  try {
    const { data, error } = await this.supabase
      .storage
      .from('equipment-images')
      .createSignedUrl(filename, 3600); // 1 hour expiry

    if (error) throw error;
    return data.signedUrl;
  } catch (error) {
    console.error('Error getting image URL:', error);
    return 'assets/default-image.png';
  }
}


// Save a new equipment entry
// async saveEquipmentEntry(entry: any): Promise<any> {
//   const { data, error } = await this.supabase
//     .from('saved_equipment')
//     .insert([entry])
//     .select()
//     .single(); // This ensures you get the inserted row with id
//   if (error) throw error;
//   return data;
// }

// Get all saved equipment entries (optionally by user)
// async getSavedEquipment(userId?: string): Promise<any[]> {
//   let query = this.supabase.from('saved_equipment').select('*').order('timestamp', { ascending: false });
//   if (userId) query = query.eq('user_id', userId);
//   const { data, error } = await query;
//   if (error) throw error;
//   return data || [];
// }

// Delete a saved equipment entry by id
// async deleteSavedEquipment(id: string): Promise<void> {
//   const { error } = await this.supabase
//     .from('saved_equipment')
//     .delete()
//     .eq('id', id);
//   if (error) throw error;
// }

logout(): Promise<any> {
  const sessionObj = JSON.parse(localStorage.getItem('session') || '{}');
  const token = sessionObj.access_token || '';
      return this.http.post(`${this.apiUrl}/logout`, {}, {
    headers: { Authorization: token }
  }).toPromise().then(res => {
    localStorage.clear();
    localStorage.setItem('logoutMessage', 'You have been logged out successfully');
    return res;
  });
}

  // --- SUPPLIER API (Backend-Driven) ---
  async addSupplier(supplierData: any): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/suppliers`, supplierData).toPromise();
      return response.supplier || null;
    } catch (error) {
      console.error('❌ Error adding supplier (backend):', error);
      throw error;
    }
  }

  async updateSupplier(id: number, supplierData: any): Promise<any> {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/suppliers/${id}`, supplierData).toPromise();
      return response.supplier || null;
    } catch (error) {
      console.error('❌ Error updating supplier (backend):', error);
      throw error;
    }
  }

  async deleteSupplier(id: number): Promise<any> {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/suppliers/${id}`).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error deleting supplier (backend):', error);
      throw error;
    }
  }

  // --- PROJECTS & PROJECT MATERIALS (Backend-Driven) ---

  // Get all projects for a user
  async getProjects(userId: string): Promise<any[]> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/projects?userId=${userId}`).toPromise();
      return response.projects || [];
    } catch (error) {
      console.error('❌ Error fetching projects (backend):', error);
      return [];
    }
  }

  // Get a single project by ID
  async getProjectById(id: string): Promise<any> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/projects/${id}`).toPromise();
      return response.project || null;
    } catch (error) {
      console.error('❌ Error fetching project by ID (backend):', error);
      return null;
    }
  }

  // Create a new project
  async createProject(project: any): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/projects`, project).toPromise();
      return response.project || null;
    } catch (error) {
      console.error('❌ Error creating project (backend):', error);
      return null;
    }
  }

  // Update a project
  async updateProject(id: string, updates: any): Promise<any> {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/projects/${id}`, updates).toPromise();
      return response.project || null;
    } catch (error) {
      console.error('❌ Error updating project (backend):', error);
      return null;
    }
  }

  // Delete a project
  async deleteProject(id: string): Promise<boolean> {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/projects/${id}`).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error deleting project (backend):', error);
      return false;
    }
  }

  // Get all materials for a project
  async getProjectMaterials(projectId: string): Promise<any[]> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/projects/${projectId}/materials`).toPromise();
      return response.materials || [];
    } catch (error) {
      console.error('❌ Error fetching project materials (backend):', error);
      return [];
    }
  }

  // Add materials to a project
  async addProjectMaterials(projectId: string, materials: any[]): Promise<any[]> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/projects/${projectId}/materials`, { materials }).toPromise();
      return response.materials || [];
    } catch (error) {
      console.error('❌ Error adding project materials:', error);
      return [];
    }
  }

  async updateProjectMaterials(projectId: string, materials: any[]): Promise<any[]> {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/projects/${projectId}/materials`, { materials }).toPromise();
      return response.materials || [];
    } catch (error) {
      console.error('❌ Error updating project materials:', error);
      return [];
    }
  }

  // Update a project material
  async updateProjectMaterial(materialId: string, updates: any): Promise<any> {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/project-materials/${materialId}`, updates).toPromise();
      return response.material || null;
    } catch (error) {
      console.error('❌ Error updating project material (backend):', error);
      return null;
    }
  }

  // Delete a project material
  async deleteProjectMaterial(materialId: string): Promise<boolean> {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/project-materials/${materialId}`).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error deleting project material (backend):', error);
      return false;
    }
  }

  // Get all projects (no userId param)
  async getAllProjects(): Promise<any[]> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/projects`).toPromise();
      return response.projects || [];
    } catch (error) {
      console.error('❌ Error fetching all projects (backend):', error);
      return [];
    }
  }

  // --- PARTS PICKER BACKEND INTEGRATION ---

  // Get all PC parts
  async getPCParts(): Promise<any[]> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/pc-parts`).toPromise();
      return response.pcParts || [];
    } catch (error) {
      console.error('❌ Error fetching PC parts from backend:', error);
      return [];
    }
  }

  // Get PC part cost history (optional, if needed)
  async getPcPartCostHistory(pcPartId: string): Promise<any[]> {
    // If you want to keep this, you can add a backend endpoint for cost history
    // For now, fallback to cost history for equipment
    try {
      const response: any = await this.http.get(`${this.apiUrl}/cost-history/${pcPartId}`).toPromise();
      return response.costHistory || [];
    } catch (error) {
      console.error('❌ Error fetching PC part cost history from backend:', error);
      return [];
    }
  }

  // Get PC part metadata (optionally by IDs)
  async getPcPartMetadata(ids?: string[]): Promise<any[]> {
    try {
      let url = `${this.apiUrl}/pc-part-metadata`;
      if (ids && ids.length > 0) {
        url += `?ids=${ids.join(',')}`;
      }
      const response: any = await this.http.get(url).toPromise();
      return response.metadata || [];
    } catch (error) {
      console.error('❌ Error fetching PC part metadata from backend:', error);
      return [];
    }
  }

  // Compatibility check
  async checkPartCompatibility(partIds: string[]): Promise<{compatible: boolean, issues: string[]}> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/compatibility`, { partIds }).toPromise();
      return response;
    } catch (error) {
      console.error('❌ Error checking compatibility (backend):', error);
      return { compatible: false, issues: ['Backend error'] };
    }
  }

  // Get compatible parts (fetch metadata and filter client-side)
  async getCompatibleParts(partId: string, category: string): Promise<any[]> {
    // Fetch all metadata and filter in the frontend for now
    const allMetadata = await this.getPcPartMetadata();
    const selectedPart = allMetadata.find(p => p.equipment_id === partId);
    if (!selectedPart) return [];
    // Simple compatibility logic (can be improved)
    switch (category) {
      case 'CPU':
        return allMetadata.filter(p => p.category === 'Motherboard' && p.supported_sockets.includes(selectedPart.cpu_socket));
      case 'Motherboard':
        return allMetadata.filter(p =>
          (p.category === 'CPU' && selectedPart.supported_sockets.includes(p.cpu_socket)) ||
          (p.category === 'RAM' && p.ram_type === selectedPart.ram_type)
        );
      case 'RAM':
        return allMetadata.filter(p => p.category === 'Motherboard' && p.ram_type === selectedPart.ram_type);
      default:
        return [];
    }
  }

  // Save a new equipment entry (saved set)
  async saveEquipmentEntry(entry: any): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/saved-equipment`, entry).toPromise();
      return response.saved || null;
    } catch (error) {
      console.error('❌ Error saving equipment entry (backend):', error);
      throw error;
    }
  }

  // Get all saved equipment entries (optionally by user)
  async getSavedEquipment(userId?: string): Promise<any[]> {
    try {
      let url = `${this.apiUrl}/saved-equipment`;
      if (userId) url += `?user_id=${userId}`;
      const response: any = await this.http.get(url).toPromise();
      return response.saved || [];
    } catch (error) {
      console.error('❌ Error fetching saved equipment (backend):', error);
      return [];
    }
  }

  // Delete a saved equipment entry by id
  async deleteSavedEquipment(id: string): Promise<void> {
    try {
      await this.http.delete(`${this.apiUrl}/saved-equipment/${id}`).toPromise();
    } catch (error) {
      console.error('❌ Error deleting saved equipment (backend):', error);
      throw error;
    }
  }

  // --- BORROW REQUESTS BACKEND INTEGRATION ---

  // Get all borrow requests (optionally filter by userId or status)
  async getBorrowRequests(userId?: string, status?: string): Promise<any[]> {
    try {
      let url = `${this.apiUrl}/borrow-requests`;
      const params = [];
      if (userId) params.push(`user_id=${userId}`);
      if (status) params.push(`status=${status}`);
      if (params.length > 0) url += `?${params.join('&')}`;
      const response: any = await this.http.get(url).toPromise();
      return response.requests || [];
    } catch (error) {
      console.error('❌ Error fetching borrow requests from backend:', error);
      return [];
    }
  }

  // Get a single borrow request with its equipment list
  async getBorrowRequestById(id: string): Promise<any> {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/borrow-requests/${id}`).toPromise();
      return response || null;
    } catch (error) {
      console.error('❌ Error fetching borrow request by ID (backend):', error);
      return null;
    }
  }

  // Create a new borrow request
  async createBorrowRequest(requestData: any): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/borrow-requests`, requestData).toPromise();
      return response.request || null;
    } catch (error) {
      console.error('❌ Error creating borrow request (backend):', error);
      throw error;
    }
  }

  // Update a borrow request
  async updateBorrowRequest(id: string, updates: any): Promise<any> {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/borrow-requests/${id}`, updates).toPromise();
      return response.request || null;
    } catch (error) {
      console.error('❌ Error updating borrow request (backend):', error);
      throw error;
    }
  }

  // Delete a borrow request
  async deleteBorrowRequest(id: string): Promise<boolean> {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/borrow-requests/${id}`).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error deleting borrow request (backend):', error);
      return false;
    }
  }

  // Get all borrow request equipment (optionally filter by borrow_request_id)
  async getBorrowRequestEquipment(borrowRequestId?: string): Promise<any[]> {
    try {
      let url = `${this.apiUrl}/borrow-request-equipment`;
      if (borrowRequestId) url += `?borrow_request_id=${borrowRequestId}`;
      const response: any = await this.http.get(url).toPromise();
      return response.equipment || [];
    } catch (error) {
      console.error('❌ Error fetching borrow request equipment (backend):', error);
      return [];
    }
  }

  // Add equipment to a borrow request
  async addBorrowRequestEquipment(equipmentData: any): Promise<any> {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/borrow-request-equipment`, equipmentData).toPromise();
      return response.equipment || null;
    } catch (error) {
      console.error('❌ Error adding borrow request equipment (backend):', error);
      throw error;
    }
  }

  // Update borrow request equipment
  async updateBorrowRequestEquipment(id: string, updates: any): Promise<any> {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/borrow-request-equipment/${id}`, updates).toPromise();
      return response.equipment || null;
    } catch (error) {
      console.error('❌ Error updating borrow request equipment (backend):', error);
      throw error;
    }
  }

  // Delete borrow request equipment
  async deleteBorrowRequestEquipment(id: string): Promise<boolean> {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/borrow-request-equipment/${id}`).toPromise();
      return response.success === true;
    } catch (error) {
      console.error('❌ Error deleting borrow request equipment (backend):', error);
      return false;
    }
  }

  async addUserAdmin(firstName: string, lastName: string, email: string, password: string) {
    try {
      const response: any = await this.http.post(`${this.apiUrl}/users`, {
        firstName, lastName, email, password
      }).toPromise();
      return response.user;
    } catch (error: any) {
      throw error.error || error;
    }
  }

  // Admin User Management Methods
  async getAdminUsers() {
    try {
      const response: any = await this.http.get(`${this.apiUrl}/admin/users`).toPromise();
      return response.users;
    } catch (error: any) {
      throw error.error || error;
    }
  }

  async updateAdminUser(userId: string, firstName: string, lastName: string, email: string) {
    try {
      const response: any = await this.http.put(`${this.apiUrl}/admin/users/${userId}`, {
        firstName, lastName, email
      }).toPromise();
      return response.user;
    } catch (error: any) {
      throw error.error || error;
    }
  }

  async deleteAdminUser(userId: string) {
    try {
      const response: any = await this.http.delete(`${this.apiUrl}/admin/users/${userId}`).toPromise();
      return response.success;
    } catch (error: any) {
      throw error.error || error;
    }
  }

  // Add a test method to check authentication and bucket access
  async testUploadAccess(): Promise<{ authenticated: boolean; buckets: string[]; error?: string }> {
    try {
      console.log('🧪 Testing upload access...');

      // Check authentication
      const { data: { session }, error: sessionError } = await this.supabase.auth.getSession();
      console.log('🔐 Session:', session ? 'Valid' : 'None', sessionError);

      // Check available buckets
      const { data: buckets, error: bucketError } = await this.supabase.storage.listBuckets();
      console.log('📦 Buckets:', buckets?.map(b => b.name), bucketError);

      return {
        authenticated: !!session,
        buckets: buckets?.map(b => b.name) || [],
        error: sessionError?.message || bucketError?.message
      };
    } catch (error: any) {
      console.error('❌ Test failed:', error);
      return {
        authenticated: false,
        buckets: [],
        error: error.message
      };
    }
  }

  async createDeliveryReceipt(receipt: any): Promise<any> {
  const { data, error } = await this.supabase
    .from('delivery_receipts')
    .insert([receipt])
    .select()
    .single();
  if (error) throw error;
  return data;
}

  async getEquipmentQuantity(equipmentId: string): Promise<number> {
    try {
      // First try inhouse table
      const { data: inhouseData, error: inhouseError } = await this.supabase
        .from('inhouse')
        .select('quantity')
        .eq('id', equipmentId)
        .single();

      if (!inhouseError && inhouseData) {
        console.log(`📊 Equipment ${equipmentId} quantity in inhouse: ${inhouseData.quantity}`);
        return inhouseData.quantity;
      }

      // If not found in inhouse, try equipments table
      const { data: equipmentData, error: equipmentError } = await this.supabase
        .from('equipments')
        .select('quantity')
        .eq('id', equipmentId)
        .single();

      if (!equipmentError && equipmentData) {
        console.log(`📊 Equipment ${equipmentId} quantity in equipments: ${equipmentData.quantity}`);
        return equipmentData.quantity;
      }

      console.error(`❌ Equipment ${equipmentId} not found in either table`);
      return 0;
    } catch (error) {
      console.error(`❌ Error getting equipment quantity for ${equipmentId}:`, error);
      return 0;
    }
  }
}