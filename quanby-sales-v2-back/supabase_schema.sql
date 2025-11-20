-- =====================================================
-- Supabase Database Schema for Quanby Sales V2
-- =====================================================
-- This SQL script creates all necessary tables, indexes, 
-- and relationships for the Quanby Sales application.
-- Run this in your Supabase SQL Editor.
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- 1. USERS TABLE
-- =====================================================
-- Stores user profiles linked to Supabase Auth
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    first_name TEXT,
    last_name TEXT,
    email TEXT UNIQUE NOT NULL,
    usertype TEXT DEFAULT 'user' CHECK (usertype IN ('admin', 'user', 'supplier')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 2. SUPPLIERS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    supplier_name TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    group_chat_link TEXT,
    facebook TEXT,
    viber TEXT,
    telegram TEXT,
    instagram TEXT,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 3. USER-SUPPLIER RELATIONSHIPS TABLE
-- =====================================================
-- Many-to-many relationship between users and suppliers
CREATE TABLE IF NOT EXISTS user_supplier_relationships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(supplier_id, user_id)
);

-- =====================================================
-- 4. EQUIPMENTS TABLE (For-sale equipment)
-- =====================================================
CREATE TABLE IF NOT EXISTS equipments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    model TEXT,
    brand TEXT,
    category TEXT,
    description TEXT,
    supplier TEXT, -- Legacy field, use supplier_id instead
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    supplier_cost DECIMAL(10, 2) DEFAULT 0,
    srp DECIMAL(10, 2) DEFAULT 0, -- Suggested Retail Price
    quantity INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Available' CHECK (status IN ('Available', 'Out of Stock', 'Discontinued')),
    barcode TEXT,
    product_images TEXT[], -- Array of image URLs (stored in 'equipment-images' bucket)
    brochure_url TEXT, -- PDF brochure URL (stored in 'equipment-brochures' bucket)
    deleted_at TIMESTAMPTZ, -- Soft delete
    delete_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 5. INHOUSE TABLE (In-house equipment inventory)
-- =====================================================
CREATE TABLE IF NOT EXISTS inhouse (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    model TEXT,
    brand TEXT,
    serial_no TEXT,
    date_acquired DATE,
    lifespan_months INTEGER,
    condition TEXT CHECK (condition IN ('Active', 'Inactive', 'Repair', 'Retired')),
    status TEXT DEFAULT 'Available' CHECK (status IN ('Available', 'Out of Stock', 'Borrowed', 'Repair')),
    item_type TEXT,
    supplier_cost DECIMAL(10, 2) DEFAULT 0,
    srp DECIMAL(10, 2) DEFAULT 0,
    quantity INTEGER DEFAULT 0,
    description TEXT,
    barcode TEXT,
    product_images TEXT[], -- Array of image URLs (stored in 'equipment-images' bucket)
    brochure_url TEXT, -- PDF brochure URL (stored in 'equipment-brochures' bucket)
    return_slip_url TEXT, -- Return slip PDF URL (stored in 'project-files' bucket)
    supplier TEXT,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    deleted_at TIMESTAMPTZ,
    delete_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 6. EQUIPMENT IMAGES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS equipment_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    equipment_id UUID REFERENCES equipments(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 7. EQUIPMENT REPAIR LOGS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS equipment_repair_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    equipment_id UUID REFERENCES equipments(id) ON DELETE CASCADE,
    repair_date DATE NOT NULL,
    repair_description TEXT,
    cost DECIMAL(10, 2),
    repaired_by TEXT,
    status TEXT DEFAULT 'Completed' CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 8. EQUIPMENT COST HISTORY TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS equipment_cost_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    equipment_id UUID REFERENCES equipments(id) ON DELETE CASCADE,
    supplier_cost DECIMAL(10, 2) NOT NULL,
    srp DECIMAL(10, 2) NOT NULL,
    date_updated DATE NOT NULL,
    entry_type TEXT DEFAULT 'edited' CHECK (entry_type IN ('initial', 'edited', 'pdf_bulk_update')),
    supplier TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 9. PROJECTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    client_name TEXT,
    client_email TEXT,
    client_phone TEXT,
    client_address TEXT,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    delivery_status TEXT DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'in_progress', 'delivered', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 10. PROJECT MATERIALS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS project_materials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    equipment_id UUID NOT NULL, -- Can reference equipments or inhouse
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price DECIMAL(10, 2),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 11. BORROW REQUESTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS borrow_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    borrower_name TEXT NOT NULL,
    borrower_department TEXT,
    borrower_contact TEXT,
    borrower_email TEXT,
    borrow_date DATE NOT NULL,
    return_date DATE NOT NULL,
    purpose TEXT NOT NULL,
    status TEXT DEFAULT 'borrowed' CHECK (status IN ('pending', 'borrowed', 'returned', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 12. BORROW REQUEST EQUIPMENT TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS borrow_request_equipment (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    borrow_request_id UUID REFERENCES borrow_requests(id) ON DELETE CASCADE,
    equipment_id UUID, -- Can reference equipments or inhouse
    inhouse_id UUID REFERENCES inhouse(id) ON DELETE SET NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    status TEXT DEFAULT 'borrowed' CHECK (status IN ('borrowed', 'returned')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 13. EQUIPMENT MOVEMENTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS equipment_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    equipment_id UUID NOT NULL,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('borrowed', 'returned', 'transferred', 'repair', 'sold')),
    borrow_request_id UUID REFERENCES borrow_requests(id) ON DELETE SET NULL,
    movement_date DATE NOT NULL,
    employee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    status TEXT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 14. RECENT ACTIVITIES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS recent_activities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    activity_type TEXT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    equipment_id UUID,
    message TEXT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 15. DELIVERY RECEIPTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS delivery_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    receipt_number TEXT UNIQUE,
    delivery_date DATE,
    client_name TEXT,
    client_signature TEXT, -- URL to signature image (stored in 'project-files' bucket)
    delivery_person TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 16. PC PART METADATA TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS pc_part_metadata (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    equipment_id UUID REFERENCES equipments(id) ON DELETE CASCADE,
    category TEXT CHECK (category IN ('CPU', 'Motherboard', 'RAM', 'GPU', 'Storage', 'PSU', 'Case', 'Cooler')),
    cpu_socket TEXT, -- For CPU
    ram_type TEXT, -- For RAM (DDR4, DDR5, etc.)
    ram_capacity INTEGER, -- For RAM (GB)
    ram_slots INTEGER, -- For Motherboard
    supported_sockets TEXT[], -- For Motherboard (array of socket types)
    storage_type TEXT, -- For Storage (SSD, HDD, NVMe)
    storage_capacity INTEGER, -- For Storage (GB)
    wattage INTEGER, -- For PSU
    form_factor TEXT, -- For various components
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 17. SAVED EQUIPMENT TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS saved_equipment (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    equipment_ids UUID[], -- Array of equipment IDs
    name TEXT,
    notes TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Users indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_usertype ON users(usertype);

-- Suppliers indexes
CREATE INDEX IF NOT EXISTS idx_suppliers_user_id ON suppliers(user_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(supplier_name);

-- Equipments indexes
CREATE INDEX IF NOT EXISTS idx_equipments_supplier_id ON equipments(supplier_id);
CREATE INDEX IF NOT EXISTS idx_equipments_category ON equipments(category);
CREATE INDEX IF NOT EXISTS idx_equipments_status ON equipments(status);
CREATE INDEX IF NOT EXISTS idx_equipments_deleted_at ON equipments(deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_equipments_brand_model ON equipments(brand, model);

-- Inhouse indexes
CREATE INDEX IF NOT EXISTS idx_inhouse_supplier_id ON inhouse(supplier_id);
CREATE INDEX IF NOT EXISTS idx_inhouse_status ON inhouse(status);
CREATE INDEX IF NOT EXISTS idx_inhouse_condition ON inhouse(condition);
CREATE INDEX IF NOT EXISTS idx_inhouse_deleted_at ON inhouse(deleted_at) WHERE deleted_at IS NULL;

-- Equipment images indexes
CREATE INDEX IF NOT EXISTS idx_equipment_images_equipment_id ON equipment_images(equipment_id);

-- Equipment repair logs indexes
CREATE INDEX IF NOT EXISTS idx_repair_logs_equipment_id ON equipment_repair_logs(equipment_id);
CREATE INDEX IF NOT EXISTS idx_repair_logs_status ON equipment_repair_logs(status);

-- Equipment cost history indexes
CREATE INDEX IF NOT EXISTS idx_cost_history_equipment_id ON equipment_cost_history(equipment_id);
CREATE INDEX IF NOT EXISTS idx_cost_history_date ON equipment_cost_history(date_updated);
CREATE INDEX IF NOT EXISTS idx_cost_history_entry_type ON equipment_cost_history(entry_type);

-- Projects indexes
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_client_name ON projects(client_name);
CREATE INDEX IF NOT EXISTS idx_projects_delivery_status ON projects(delivery_status);

-- Project materials indexes
CREATE INDEX IF NOT EXISTS idx_project_materials_project_id ON project_materials(project_id);
CREATE INDEX IF NOT EXISTS idx_project_materials_equipment_id ON project_materials(equipment_id);

-- Borrow requests indexes
CREATE INDEX IF NOT EXISTS idx_borrow_requests_user_id ON borrow_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_borrow_requests_status ON borrow_requests(status);
CREATE INDEX IF NOT EXISTS idx_borrow_requests_borrow_date ON borrow_requests(borrow_date);

-- Borrow request equipment indexes
CREATE INDEX IF NOT EXISTS idx_borrow_request_equipment_request_id ON borrow_request_equipment(borrow_request_id);
CREATE INDEX IF NOT EXISTS idx_borrow_request_equipment_equipment_id ON borrow_request_equipment(equipment_id);
CREATE INDEX IF NOT EXISTS idx_borrow_request_equipment_inhouse_id ON borrow_request_equipment(inhouse_id);

-- Equipment movements indexes
CREATE INDEX IF NOT EXISTS idx_equipment_movements_equipment_id ON equipment_movements(equipment_id);
CREATE INDEX IF NOT EXISTS idx_equipment_movements_type ON equipment_movements(movement_type);
CREATE INDEX IF NOT EXISTS idx_equipment_movements_date ON equipment_movements(movement_date);

-- Recent activities indexes
CREATE INDEX IF NOT EXISTS idx_recent_activities_timestamp ON recent_activities(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_recent_activities_user_id ON recent_activities(user_id);
CREATE INDEX IF NOT EXISTS idx_recent_activities_project_id ON recent_activities(project_id);

-- Delivery receipts indexes
CREATE INDEX IF NOT EXISTS idx_delivery_receipts_project_id ON delivery_receipts(project_id);
CREATE INDEX IF NOT EXISTS idx_delivery_receipts_receipt_number ON delivery_receipts(receipt_number);

-- PC part metadata indexes
CREATE INDEX IF NOT EXISTS idx_pc_part_metadata_equipment_id ON pc_part_metadata(equipment_id);
CREATE INDEX IF NOT EXISTS idx_pc_part_metadata_category ON pc_part_metadata(category);

-- Saved equipment indexes
CREATE INDEX IF NOT EXISTS idx_saved_equipment_user_id ON saved_equipment(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_equipment_timestamp ON saved_equipment(timestamp DESC);

-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================
-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_supplier_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE inhouse ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_repair_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_cost_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE borrow_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE borrow_request_equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE recent_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE pc_part_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_equipment ENABLE ROW LEVEL SECURITY;

-- Basic policies (adjust based on your security requirements)
-- Allow authenticated users to read their own data
CREATE POLICY "Users can view own profile" ON users
    FOR SELECT USING (auth.uid() = id);

-- Allow service role to manage all data (for backend API)
-- Note: Your backend uses service role key, so it bypasses RLS
-- These policies are for direct client access

-- Allow all authenticated users to read equipments (adjust as needed)
CREATE POLICY "Authenticated users can view equipments" ON equipments
    FOR SELECT USING (auth.role() = 'authenticated');

-- Allow all authenticated users to read suppliers
CREATE POLICY "Authenticated users can view suppliers" ON suppliers
    FOR SELECT USING (auth.role() = 'authenticated');

-- Allow users to view their own projects
CREATE POLICY "Users can view own projects" ON projects
    FOR SELECT USING (auth.uid() = user_id);

-- Allow users to view their own borrow requests
CREATE POLICY "Users can view own borrow requests" ON borrow_requests
    FOR SELECT USING (auth.uid() = user_id);

-- =====================================================
-- FUNCTIONS AND TRIGGERS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_suppliers_updated_at BEFORE UPDATE ON suppliers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_equipments_updated_at BEFORE UPDATE ON equipments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_inhouse_updated_at BEFORE UPDATE ON inhouse
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_equipment_repair_logs_updated_at BEFORE UPDATE ON equipment_repair_logs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_project_materials_updated_at BEFORE UPDATE ON project_materials
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_borrow_requests_updated_at BEFORE UPDATE ON borrow_requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_borrow_request_equipment_updated_at BEFORE UPDATE ON borrow_request_equipment
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_delivery_receipts_updated_at BEFORE UPDATE ON delivery_receipts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================
COMMENT ON TABLE users IS 'User profiles linked to Supabase Auth';
COMMENT ON TABLE suppliers IS 'Supplier/vendor information';
COMMENT ON TABLE equipments IS 'For-sale equipment inventory';
COMMENT ON TABLE inhouse IS 'In-house operational equipment inventory';
COMMENT ON TABLE projects IS 'Client projects';
COMMENT ON TABLE project_materials IS 'Equipment/materials assigned to projects';
COMMENT ON TABLE borrow_requests IS 'Equipment borrowing requests';
COMMENT ON TABLE equipment_cost_history IS 'Historical cost tracking for equipment';

-- =====================================================
-- END OF SCHEMA
-- =====================================================

