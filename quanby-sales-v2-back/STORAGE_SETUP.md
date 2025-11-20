# File Storage Setup Guide

This document explains where images and PDFs are uploaded and stored in the Quanby Sales V2 application.

## Overview

The application uses **Supabase Storage** to store files. Files are uploaded to storage buckets, and the URLs are stored in the database.

## Storage Buckets Required

You need to create the following storage buckets in your Supabase project:

1. **`equipment-images`** - For equipment product images
2. **`equipment-brochures`** - For equipment PDF brochures
3. **`supplier-images`** - For supplier profile images
4. **`project-files`** - For project-related files (PDFs, documents)
5. **`profile-pictures`** - For user profile pictures (optional)

## How to Create Storage Buckets in Supabase

1. Go to your Supabase project dashboard
2. Navigate to **Storage** in the left sidebar
3. Click **"New bucket"** or **"Create bucket"**
4. For each bucket, configure:

### Bucket Configuration

#### 1. equipment-images
- **Name**: `equipment-images`
- **Public**: ✅ Yes (so images can be accessed via URL)
- **File size limit**: 50 MB
- **Allowed MIME types**: `image/*` (or specific: `image/jpeg`, `image/png`, `image/webp`)

#### 2. equipment-brochures
- **Name**: `equipment-brochures`
- **Public**: ✅ Yes
- **File size limit**: 50 MB
- **Allowed MIME types**: `application/pdf`

#### 3. supplier-images
- **Name**: `supplier-images`
- **Public**: ✅ Yes
- **File size limit**: 50 MB
- **Allowed MIME types**: `image/*`

#### 4. project-files
- **Name**: `project-files`
- **Public**: ✅ Yes
- **File size limit**: 50 MB
- **Allowed MIME types**: `application/pdf`, `image/*`, `application/*`

#### 5. profile-pictures (Optional)
- **Name**: `profile-pictures`
- **Public**: ✅ Yes
- **File size limit**: 10 MB
- **Allowed MIME types**: `image/*`

## Database Fields That Store File URLs

### Equipment Images
**Table**: `equipments` and `inhouse`
**Field**: `product_images TEXT[]`
- Stores an array of image URLs
- Example: `['https://xxx.supabase.co/storage/v1/object/public/equipment-images/1234567890-image1.jpg', 'https://xxx.supabase.co/storage/v1/object/public/equipment-images/1234567891-image2.jpg']`

### Equipment Brochures (PDFs)
**Table**: `equipments` and `inhouse`
**Field**: `brochure_url TEXT`
- Stores a single PDF URL
- Example: `'https://xxx.supabase.co/storage/v1/object/public/equipment-brochures/1234567890-brochure.pdf'`

### Return Slip (PDF)
**Table**: `inhouse`
**Field**: `return_slip_url TEXT`
- Stores return slip PDF URL
- Example: `'https://xxx.supabase.co/storage/v1/object/public/project-files/1234567890-return-slip.pdf'`

### Project Files
**Table**: `projects`
**Field**: `file_url TEXT[]` (if exists) or stored separately
- Stores project-related file URLs
- Used in project-materials component

### Client Signature (Image)
**Table**: `delivery_receipts`
**Field**: `client_signature TEXT`
- Stores signature image URL
- Example: `'https://xxx.supabase.co/storage/v1/object/public/project-files/1234567890-signature.png'`

## Upload Flow

### Frontend Upload (Images & PDFs)
1. User selects file(s) in the UI
2. File is uploaded to Supabase Storage bucket using `supabase.storage.from(bucketName).upload()`
3. Public URL is retrieved using `getPublicUrl()`
4. URL is stored in the database table

### Backend Upload (PDF Cost Update)
1. PDF is temporarily uploaded to backend server (`/uploads` folder)
2. PDF is processed and data extracted
3. Temporary file is deleted
4. No permanent storage - only processing

## Code Locations

### Frontend Upload Service
**File**: `quanby-sales-v2-front-chan/src/app/services/supabase.service.ts`
**Method**: `uploadFile(file, bucketName, skipAuthCheck)`

### Upload Usage Examples

#### Equipment Images
```typescript
// In add-equipment.component.ts
const url = await this.supabaseService.uploadFile(
  file, 
  'equipment-images', 
  true
);
```

#### Equipment Brochures
```typescript
// In add-equipment.component.ts
const brochureUrl = await this.supabaseService.uploadFile(
  brochureFile, 
  'equipment-brochures', 
  true
);
```

#### Project Files
```typescript
// In project-materials.component.ts
const { data, error } = await this.supabase.storage
  .from('project-files')
  .upload(fileName, file);
```

#### Supplier Images
```typescript
// In supabase-auth.service.ts
const { data: uploadData, error } = await this.supabase.storage
  .from('supplier-images')
  .upload(fileName, file);
```

### Backend PDF Processing
**File**: `quanby-sales-v2-back-chan/src/routes/pdf-cost-update.js`
- Uses `multer` to handle file uploads
- Files stored temporarily in `src/uploads/` folder
- Processed and deleted after extraction

## Storage Bucket Policies

After creating buckets, you need to set up policies to allow uploads:

### Allow Authenticated Users to Upload

Go to **Storage** → Select bucket → **Policies** → **New Policy**

**Policy Name**: "Allow authenticated uploads"
**Policy Definition**:
```sql
-- Allow authenticated users to upload
CREATE POLICY "Allow authenticated uploads"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'equipment-images');
```

Repeat for each bucket, changing `bucket_id` accordingly.

### Allow Public Read Access

```sql
-- Allow public read access
CREATE POLICY "Allow public read access"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'equipment-images');
```

## File Size Limits

- **Frontend**: 50 MB per file (enforced in code)
- **Backend PDF**: 10 MB per file (enforced in multer config)
- **Supabase Storage**: Default is 50 MB, can be increased in bucket settings

## File Naming Convention

Files are automatically renamed with timestamps to prevent conflicts:
- Format: `{timestamp}-{original-filename}`
- Example: `1704123456789-product-image.jpg`

## Accessing Files

Once uploaded, files are accessible via public URLs:
```
https://{project-id}.supabase.co/storage/v1/object/public/{bucket-name}/{file-path}
```

## Troubleshooting

### Error: "Storage bucket not found"
- Make sure you've created the bucket in Supabase Storage
- Check the bucket name matches exactly (case-sensitive)

### Error: "Authentication required"
- User must be logged in to upload files
- Check that RLS policies allow authenticated users

### Error: "File too large"
- Check file size limits in bucket settings
- Frontend enforces 50 MB limit
- Backend PDF processing enforces 10 MB limit

### Files not displaying
- Check that bucket is set to **Public**
- Verify the URL is correct in the database
- Check browser console for CORS or access errors

## SQL to Add Missing Storage Buckets (if needed)

Supabase Storage buckets are created through the dashboard UI, not SQL. However, you can verify buckets exist by checking the `storage.buckets` table:

```sql
SELECT * FROM storage.buckets;
```

## Summary

- **Images**: Stored in `equipment-images`, `supplier-images`, `profile-pictures` buckets
- **PDFs**: Stored in `equipment-brochures`, `project-files` buckets
- **URLs**: Stored in database tables as TEXT or TEXT[] fields
- **Access**: Public buckets allow direct URL access
- **Upload**: Handled by frontend using Supabase Storage API

