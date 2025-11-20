const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
const supabase = require('../index').supabase || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// Get all equipments for a supplier by supplier id
router.get('/:id/equipments', async (req, res) => {
  const { id } = req.params;
  try {
    // First, get the supplier name from the supplier ID
    const { data: supplier, error: supplierError } = await supabase
      .from('suppliers')
      .select('supplier_name')
      .eq('id', id)
      .single();
    
    if (supplierError) {
      console.error('Error fetching supplier:', supplierError);
      return res.status(500).json({ error: supplierError.message });
    }
    
    if (!supplier) {
      return res.status(404).json({ error: 'Supplier not found' });
    }
    
    // Fetch all equipment for this supplier by supplier_id (preferred) or supplier name (legacy)
    const { data: equipments, error: equipmentError } = await supabase
      .from('equipments')
      .select('*')
      .or(`supplier_id.eq.${id},supplier.eq.${supplier.supplier_name}`);
      
    if (equipmentError) {
      console.error('Error fetching equipment:', equipmentError);
      return res.status(500).json({ error: equipmentError.message });
    }
    
    res.json({ equipments: equipments || [] });
  } catch (err) {
    console.error('Error in /:id/equipments:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/suppliers - Admin creates a supplier
router.post('/', async (req, res) => {
  const {
    supplier_name,
    contact_person,
    phone,
    email,
    address,
    group_chat_link,
    facebook,
    viber,
    telegram,
    instagram,
    password,
    assignedUserIds = []
  } = req.body;
  try {
    // 1. Create supplier user in Supabase Auth (admin)
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) {
      console.error('[Supabase Admin CreateUser Error]:', error);
      return res.status(400).json({ error: error.message });
    }
    const user_id = data.user.id;

    // 2. Insert supplier in suppliers table (only valid fields)
    const supplierInsertObj = {
      supplier_name,
      contact_person,
      phone,
      email,
      address,
      group_chat_link,
      facebook,
      viber,
      telegram,
      instagram,
      user_id
    };
    const { data: supplierData, error: supplierError } = await supabase
      .from('suppliers')
      .insert([supplierInsertObj])
      .select()
      .single();
    if (supplierError) {
      console.error('[Supabase Insert Supplier Error]:', supplierError);
      return res.status(400).json({ error: supplierError.message });
    }

    // 3. Create user-supplier relationships if assignedUserIds provided
    if (Array.isArray(assignedUserIds) && assignedUserIds.length > 0) {
      const relationships = assignedUserIds.map(userId => ({
        supplier_id: supplierData.id,
        user_id: userId,
        created_at: new Date().toISOString()
      }));
      const { error: relError } = await supabase
        .from('user_supplier_relationships')
        .insert(relationships);
      if (relError) {
        console.error('[Supabase Insert User-Supplier Relationships Error]:', relError);
        // Not a fatal error, continue
      }
    }

    res.json({ success: true, supplier: supplierData });
  } catch (err) {
    console.error('[Unhandled Error in /api/suppliers]:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update supplier by id
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const updates = req.body;
    
    // If supplier_name is being updated, we need to update equipment records too
    if (updates.supplier_name) {
      // First, get the current supplier name
      const { data: currentSupplier, error: fetchError } = await supabase
        .from('suppliers')
        .select('supplier_name')
        .eq('id', id)
        .single();
        
      if (fetchError) {
        console.error('Error fetching current supplier:', fetchError);
        return res.status(500).json({ error: fetchError.message });
      }
      
      if (currentSupplier && currentSupplier.supplier_name !== updates.supplier_name) {
        
        // Update all equipment records that reference the old supplier name
        const { error: equipmentUpdateError } = await supabase
          .from('equipments')
          .update({ supplier: updates.supplier_name })
          .eq('supplier', currentSupplier.supplier_name);
          
        if (equipmentUpdateError) {
          console.error('Error updating equipment supplier references:', equipmentUpdateError);
          return res.status(500).json({ error: equipmentUpdateError.message });
        }
        
      }
    }
    
    // Update the supplier record
    const { data, error } = await supabase
      .from('suppliers')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
      
    if (error) return res.status(500).json({ error: error.message });
    res.json({ supplier: data });
  } catch (err) {
    console.error('Error updating supplier:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete supplier by id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('suppliers')
      .delete()
      .eq('id', id);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
