-- =====================================================
-- Supabase Storage Buckets Setup for Quanby Sales V2
-- =====================================================
-- This SQL script creates all necessary storage buckets
-- for images and PDFs based on actual codebase usage.
-- Run this in your Supabase SQL Editor.
-- =====================================================

-- =====================================================
-- CREATE STORAGE BUCKETS
-- =====================================================
-- Based on codebase scan, these are the exact bucket names used:

-- 1. equipment-images
--    Used for: Equipment product images (equipments & inhouse tables)
--    Found in: supabase.service.ts, add-equipment.component.ts
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'equipment-images',
  'equipment-images',
  true,
  52428800, -- 50 MB in bytes
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- 2. equipment-brochures
--    Used for: Equipment PDF brochures (equipments & inhouse tables)
--    Found in: supabase.service.ts, add-equipment.component.ts
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'equipment-brochures',
  'equipment-brochures',
  true,
  52428800, -- 50 MB in bytes
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- 3. supplier-images
--    Used for: Supplier profile images
--    Found in: supabase-auth.service.ts
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'supplier-images',
  'supplier-images',
  true,
  52428800, -- 50 MB in bytes
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- 4. project-files
--    Used for: Project documents, return slips, client signatures
--    Found in: project-materials.component.ts
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'project-files',
  'project-files',
  true,
  52428800, -- 50 MB in bytes
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
ON CONFLICT (id) DO NOTHING;

-- 5. profile-pictures
--    Used for: User profile pictures (optional, defined in type but may not be actively used)
--    Found in: supabase.service.ts (type definition)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-pictures',
  'profile-pictures',
  true,
  10485760, -- 10 MB in bytes
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- STORAGE POLICIES - Allow Authenticated Users to Upload
-- =====================================================

-- Policy for equipment-images: Allow authenticated users to upload
DROP POLICY IF EXISTS "Allow authenticated uploads to equipment-images" ON storage.objects;
CREATE POLICY "Allow authenticated uploads to equipment-images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'equipment-images');

-- Policy for equipment-brochures: Allow authenticated users to upload
DROP POLICY IF EXISTS "Allow authenticated uploads to equipment-brochures" ON storage.objects;
CREATE POLICY "Allow authenticated uploads to equipment-brochures"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'equipment-brochures');

-- Policy for supplier-images: Allow authenticated users to upload
DROP POLICY IF EXISTS "Allow authenticated uploads to supplier-images" ON storage.objects;
CREATE POLICY "Allow authenticated uploads to supplier-images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'supplier-images');

-- Policy for project-files: Allow authenticated users to upload
DROP POLICY IF EXISTS "Allow authenticated uploads to project-files" ON storage.objects;
CREATE POLICY "Allow authenticated uploads to project-files"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'project-files');

-- Policy for profile-pictures: Allow authenticated users to upload
DROP POLICY IF EXISTS "Allow authenticated uploads to profile-pictures" ON storage.objects;
CREATE POLICY "Allow authenticated uploads to profile-pictures"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'profile-pictures');

-- =====================================================
-- STORAGE POLICIES - Allow Public Read Access
-- =====================================================

-- Policy for equipment-images: Allow public read
DROP POLICY IF EXISTS "Allow public read access to equipment-images" ON storage.objects;
CREATE POLICY "Allow public read access to equipment-images"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'equipment-images');

-- Policy for equipment-brochures: Allow public read
DROP POLICY IF EXISTS "Allow public read access to equipment-brochures" ON storage.objects;
CREATE POLICY "Allow public read access to equipment-brochures"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'equipment-brochures');

-- Policy for supplier-images: Allow public read
DROP POLICY IF EXISTS "Allow public read access to supplier-images" ON storage.objects;
CREATE POLICY "Allow public read access to supplier-images"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'supplier-images');

-- Policy for project-files: Allow public read
DROP POLICY IF EXISTS "Allow public read access to project-files" ON storage.objects;
CREATE POLICY "Allow public read access to project-files"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'project-files');

-- Policy for profile-pictures: Allow public read
DROP POLICY IF EXISTS "Allow public read access to profile-pictures" ON storage.objects;
CREATE POLICY "Allow public read access to profile-pictures"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'profile-pictures');

-- =====================================================
-- STORAGE POLICIES - Allow Authenticated Users to Update/Delete
-- =====================================================

-- Policy for equipment-images: Allow authenticated users to update
DROP POLICY IF EXISTS "Allow authenticated updates to equipment-images" ON storage.objects;
CREATE POLICY "Allow authenticated updates to equipment-images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'equipment-images')
WITH CHECK (bucket_id = 'equipment-images');

-- Policy for equipment-images: Allow authenticated users to delete
DROP POLICY IF EXISTS "Allow authenticated deletes to equipment-images" ON storage.objects;
CREATE POLICY "Allow authenticated deletes to equipment-images"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'equipment-images');

-- Policy for equipment-brochures: Allow authenticated users to update
DROP POLICY IF EXISTS "Allow authenticated updates to equipment-brochures" ON storage.objects;
CREATE POLICY "Allow authenticated updates to equipment-brochures"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'equipment-brochures')
WITH CHECK (bucket_id = 'equipment-brochures');

-- Policy for equipment-brochures: Allow authenticated users to delete
DROP POLICY IF EXISTS "Allow authenticated deletes to equipment-brochures" ON storage.objects;
CREATE POLICY "Allow authenticated deletes to equipment-brochures"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'equipment-brochures');

-- Policy for supplier-images: Allow authenticated users to update
DROP POLICY IF EXISTS "Allow authenticated updates to supplier-images" ON storage.objects;
CREATE POLICY "Allow authenticated updates to supplier-images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'supplier-images')
WITH CHECK (bucket_id = 'supplier-images');

-- Policy for supplier-images: Allow authenticated users to delete
DROP POLICY IF EXISTS "Allow authenticated deletes to supplier-images" ON storage.objects;
CREATE POLICY "Allow authenticated deletes to supplier-images"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'supplier-images');

-- Policy for project-files: Allow authenticated users to update
DROP POLICY IF EXISTS "Allow authenticated updates to project-files" ON storage.objects;
CREATE POLICY "Allow authenticated updates to project-files"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'project-files')
WITH CHECK (bucket_id = 'project-files');

-- Policy for project-files: Allow authenticated users to delete
DROP POLICY IF EXISTS "Allow authenticated deletes to project-files" ON storage.objects;
CREATE POLICY "Allow authenticated deletes to project-files"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'project-files');

-- Policy for profile-pictures: Allow authenticated users to update
DROP POLICY IF EXISTS "Allow authenticated updates to profile-pictures" ON storage.objects;
CREATE POLICY "Allow authenticated updates to profile-pictures"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'profile-pictures')
WITH CHECK (bucket_id = 'profile-pictures');

-- Policy for profile-pictures: Allow authenticated users to delete
DROP POLICY IF EXISTS "Allow authenticated deletes to profile-pictures" ON storage.objects;
CREATE POLICY "Allow authenticated deletes to profile-pictures"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'profile-pictures');

-- =====================================================
-- VERIFY BUCKETS WERE CREATED
-- =====================================================
-- Run this query to verify all buckets exist:
-- SELECT id, name, public, file_size_limit, allowed_mime_types 
-- FROM storage.buckets 
-- WHERE id IN ('equipment-images', 'equipment-brochures', 'supplier-images', 'project-files', 'profile-pictures')
-- ORDER BY name;

-- =====================================================
-- BUCKET USAGE SUMMARY
-- =====================================================
-- Based on codebase scan:
--
-- 1. equipment-images
--    - Used in: supabase.service.ts, add-equipment.component.ts
--    - Stores: Equipment product images (array in product_images field)
--    - Also used for: Return slips (line 1018 in add-equipment - might be a bug, should be project-files)
--
-- 2. equipment-brochures
--    - Used in: supabase.service.ts, add-equipment.component.ts
--    - Stores: Equipment PDF brochures (brochure_url field)
--
-- 3. supplier-images
--    - Used in: supabase-auth.service.ts
--    - Stores: Supplier profile images
--
-- 4. project-files
--    - Used in: project-materials.component.ts
--    - Stores: Project documents, return slips, client signatures
--
-- 5. profile-pictures
--    - Defined in: supabase.service.ts (type definition)
--    - May not be actively used yet, but included for future use
--
-- =====================================================
-- END OF STORAGE SETUP
-- =====================================================

