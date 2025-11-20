const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// Get all projects (optionally filtered by userId)
router.get('/projects', async (req, res) => {
  const userId = req.query.userId;
  try {
    let query = supabase.from('projects').select('*');
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    res.json({ projects: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get a single project by ID
router.get('/projects/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const { data, error } = await supabase.from('projects').select('*').eq('id', id).single();
    if (error) return res.status(404).json({ error: error.message });
    res.json({ project: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create a new project
router.post('/projects', async (req, res) => {
  try {
    const project = req.body;
    const { data, error } = await supabase.from('projects').insert([project]).select().single();
    if (error) return res.status(500).json({ error: error.message });
    res.json({ project: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update a project
router.put('/projects/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const updates = req.body;
    // Try to fetch the project before updating
    const { data: existing, error: fetchError } = await supabase.from('projects').select('*').eq('id', id).single();
    if (fetchError) {
      console.error('Fetch before update error:', fetchError);
    }
    const { data, error } = await supabase
      .from('projects')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Supabase update error:', error);
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Project not found' });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ project: data });
  } catch (err) {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete a project
router.delete('/projects/:id', async (req, res) => {
  const { id } = req.params;
  try {
    // Get all project materials before deleting the project
    const { data: projectMaterials, error: fetchError } = await supabase
      .from('project_materials')
      .select('*')
      .eq('project_id', id);
    
    if (fetchError) {
      console.error('Error fetching project materials:', fetchError);
      return res.status(500).json({ error: fetchError.message });
    }
    
    // Delete the project
    const { error } = await supabase.from('projects').delete().eq('id', id);
    if (error) return res.status(500).json({ error: error.message });
    
    // Restore stock for all project materials
    if (projectMaterials && projectMaterials.length > 0) {
      console.log(`🔄 Restoring stock for ${projectMaterials.length} materials from deleted project ${id}`);
      
      for (const material of projectMaterials) {
        if (material.quantity > 0) {
          try {
            console.log(`🔄 Restoring stock for equipment ${material.equipment_id}, quantity: ${material.quantity}`);
            
            // First check if equipment exists in 'inhouse' table
            const { data: inhouseData, error: inhouseError } = await supabase
              .from('inhouse')
              .select('quantity')
              .eq('id', material.equipment_id)
              .single();
            
            if (!inhouseError && inhouseData) {
              // Update inhouse table
              const updatedQuantity = inhouseData.quantity + material.quantity;
              const { error: updateError } = await supabase
                .from('inhouse')
                .update({
                  quantity: updatedQuantity,
                  status: updatedQuantity > 0 ? 'Available' : 'Out of Stock',
                  condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
                })
                .eq('id', material.equipment_id);
              
              if (updateError) {
                console.error(`❌ Error updating inhouse equipment ${material.equipment_id}:`, updateError);
              } else {
                console.log(`✅ Successfully restored inhouse equipment ${material.equipment_id} by ${material.quantity}. New quantity: ${updatedQuantity}`);
              }
            } else {
              // Fallback to check equipments table
              console.log(`⚠ Equipment ${material.equipment_id} not found in inhouse table, checking equipments table...`);
              const { data: equipmentsData, error: equipmentsError } = await supabase
                .from('equipments')
                .select('quantity')
                .eq('id', material.equipment_id)
                .single();
              
              if (!equipmentsError && equipmentsData) {
                const updatedQuantity = equipmentsData.quantity + material.quantity;
                const { error: updateError } = await supabase
                  .from('equipments')
                  .update({
                    quantity: updatedQuantity,
                    status: updatedQuantity > 0 ? 'Available' : 'Out of Stock'
                  })
                  .eq('id', material.equipment_id);
                
                if (updateError) {
                  console.error(`❌ Error updating equipments table for ${material.equipment_id}:`, updateError);
                } else {
                  console.log(`✅ Successfully restored equipment ${material.equipment_id} by ${material.quantity}. New quantity: ${updatedQuantity}`);
                }
              } else {
                console.error(`❌ Equipment ${material.equipment_id} not found in either inhouse or equipments table`);
              }
            }
          } catch (stockError) {
            console.error(`❌ Error restoring stock for equipment ${material.equipment_id}:`, stockError);
          }
        }
      }
    }
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all project materials for a project
router.get('/projects/:id/materials', async (req, res) => {
  const { id } = req.params;
  try {
    const { data, error } = await supabase.from('project_materials').select('*').eq('project_id', id);
    if (error) {
      console.error('Supabase error in GET /projects/:id/materials:', error, 'Project ID:', id);
      return res.status(500).json({ error: error.message });
    }
    res.json({ materials: data });
  } catch (err) {
    console.error('Server error in GET /projects/:id/materials:', err, 'Project ID:', id, 'Stack:', err.stack);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

// Add materials to a project
router.post('/projects/:id/materials', async (req, res) => {
  const { id } = req.params;
  const materials = req.body.materials;
  console.log('🔍 Debug: Adding materials to project:', id);
  console.log('🔍 Debug: Materials received:', materials);
  
  try {
    const inserts = materials.map(m => ({ ...m, project_id: id }));
    console.log('🔍 Debug: Inserts to database:', inserts);
    
    // Insert project materials
    const { data, error } = await supabase.from('project_materials').insert(inserts).select();
    console.log('🔍 Debug: Supabase response - data:', data);
    console.log('🔍 Debug: Supabase response - error:', error);
    
    if (error) return res.status(500).json({ error: error.message });
    
    // Decrement equipment quantities in inventory
    console.log('🔄 Starting stock decrement for project materials...');
    for (const material of materials) {
      try {
        console.log(`🔄 Decrementing stock for equipment ID: ${material.equipment_id}, quantity: ${material.quantity}`);
        
        // First check if equipment exists in 'inhouse' table
        const { data: inhouseData, error: inhouseError } = await supabase
          .from('inhouse')
          .select('quantity')
          .eq('id', material.equipment_id)
          .single();
        
        if (!inhouseError && inhouseData) {
          // Update inhouse table
          const updatedQuantity = Math.max(0, inhouseData.quantity - material.quantity);
          const { error: updateError } = await supabase
            .from('inhouse')
            .update({
              quantity: updatedQuantity,
              status: updatedQuantity > 0 ? 'Available' : 'Out of Stock',
              condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
            })
            .eq('id', material.equipment_id);
          
          if (updateError) {
            console.error(`❌ Error updating inhouse equipment ${material.equipment_id}:`, updateError);
          } else {
            console.log(`✅ Successfully decremented inhouse equipment ${material.equipment_id} by ${material.quantity}. New quantity: ${updatedQuantity}`);
          }
        } else {
          // Fallback to check equipments table
          console.log(`⚠ Equipment ${material.equipment_id} not found in inhouse table, checking equipments table...`);
          const { data: equipmentsData, error: equipmentsError } = await supabase
            .from('equipments')
            .select('quantity')
            .eq('id', material.equipment_id)
            .single();
          
          if (!equipmentsError && equipmentsData) {
            const updatedQuantity = Math.max(0, equipmentsData.quantity - material.quantity);
            const { error: updateError } = await supabase
              .from('equipments')
              .update({
                quantity: updatedQuantity,
                status: updatedQuantity > 0 ? 'Available' : 'Out of Stock'
              })
              .eq('id', material.equipment_id);
            
            if (updateError) {
              console.error(`❌ Error updating equipments table for ${material.equipment_id}:`, updateError);
            } else {
              console.log(`✅ Successfully decremented equipment ${material.equipment_id} by ${material.quantity}. New quantity: ${updatedQuantity}`);
            }
          } else {
            console.error(`❌ Equipment ${material.equipment_id} not found in either inhouse or equipments table`);
          }
        }
      } catch (decrementError) {
        console.error(`❌ Error decrementing stock for equipment ${material.equipment_id}:`, decrementError);
        // Continue with other materials even if one fails
      }
    }
    
    res.json({ materials: data });
  } catch (err) {
    console.error('❌ Error in POST /projects/:id/materials:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update a project material
router.put('/project-materials/:materialId', async (req, res) => {
  const { materialId } = req.params;
  try {
    const updates = req.body;
    
    // Get the current material data before updating
    const { data: currentMaterial, error: fetchError } = await supabase
      .from('project_materials')
      .select('*')
      .eq('id', materialId)
      .single();
    
    if (fetchError) {
      console.error('Error fetching current material:', fetchError);
      return res.status(500).json({ error: fetchError.message });
    }
    
    // Update the project material
    const { data, error } = await supabase.from('project_materials').update(updates).eq('id', materialId).select().single();
    if (error) return res.status(500).json({ error: error.message });
    
    // Handle stock changes if quantity was updated
    if (updates.quantity !== undefined && currentMaterial) {
      const quantityDifference = updates.quantity - currentMaterial.quantity;
      
      if (quantityDifference !== 0) {
        console.log(`🔄 Quantity changed for material ${materialId}: ${currentMaterial.quantity} -> ${updates.quantity} (difference: ${quantityDifference})`);
        
        try {
          // First check if equipment exists in 'inhouse' table
          const { data: inhouseData, error: inhouseError } = await supabase
            .from('inhouse')
            .select('quantity')
            .eq('id', currentMaterial.equipment_id)
            .single();
          
          if (!inhouseError && inhouseData) {
            // Update inhouse table
            const updatedQuantity = Math.max(0, inhouseData.quantity - quantityDifference);
            const { error: updateError } = await supabase
              .from('inhouse')
              .update({
                quantity: updatedQuantity,
                status: updatedQuantity > 0 ? 'Available' : 'Out of Stock',
                condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
              })
              .eq('id', currentMaterial.equipment_id);
            
            if (updateError) {
              console.error(`❌ Error updating inhouse equipment ${currentMaterial.equipment_id}:`, updateError);
            } else {
              console.log(`✅ Successfully updated inhouse equipment ${currentMaterial.equipment_id} by ${quantityDifference}. New quantity: ${updatedQuantity}`);
            }
          } else {
            // Fallback to check equipments table
            console.log(`⚠ Equipment ${currentMaterial.equipment_id} not found in inhouse table, checking equipments table...`);
            const { data: equipmentsData, error: equipmentsError } = await supabase
              .from('equipments')
              .select('quantity')
              .eq('id', currentMaterial.equipment_id)
              .single();
            
            if (!equipmentsError && equipmentsData) {
              const updatedQuantity = Math.max(0, equipmentsData.quantity - quantityDifference);
              const { error: updateError } = await supabase
                .from('equipments')
                .update({
                  quantity: updatedQuantity,
                  status: updatedQuantity > 0 ? 'Available' : 'Out of Stock'
                })
                .eq('id', currentMaterial.equipment_id);
              
              if (updateError) {
                console.error(`❌ Error updating equipments table for ${currentMaterial.equipment_id}:`, updateError);
              } else {
                console.log(`✅ Successfully updated equipment ${currentMaterial.equipment_id} by ${quantityDifference}. New quantity: ${updatedQuantity}`);
              }
            } else {
              console.error(`❌ Equipment ${currentMaterial.equipment_id} not found in either inhouse or equipments table`);
            }
          }
        } catch (stockError) {
          console.error(`❌ Error updating stock for equipment ${currentMaterial.equipment_id}:`, stockError);
        }
      }
    }
    
    res.json({ material: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete a project material
router.delete('/project-materials/:materialId', async (req, res) => {
  const { materialId } = req.params;
  try {
    // Get the material data before deleting
    const { data: materialToDelete, error: fetchError } = await supabase
      .from('project_materials')
      .select('*')
      .eq('id', materialId)
      .single();
    
    if (fetchError) {
      console.error('Error fetching material to delete:', fetchError);
      return res.status(500).json({ error: fetchError.message });
    }
    
    // Delete the project material
    const { error } = await supabase.from('project_materials').delete().eq('id', materialId);
    if (error) return res.status(500).json({ error: error.message });
    
    // Restore stock if material was deleted
    if (materialToDelete && materialToDelete.quantity > 0) {
      console.log(`🔄 Restoring stock for equipment ${materialToDelete.equipment_id}, quantity: ${materialToDelete.quantity}`);
      
      try {
        // First check if equipment exists in 'inhouse' table
        const { data: inhouseData, error: inhouseError } = await supabase
          .from('inhouse')
          .select('quantity')
          .eq('id', materialToDelete.equipment_id)
          .single();
        
        if (!inhouseError && inhouseData) {
          // Update inhouse table
          const updatedQuantity = inhouseData.quantity + materialToDelete.quantity;
          const { error: updateError } = await supabase
            .from('inhouse')
            .update({
              quantity: updatedQuantity,
              status: updatedQuantity > 0 ? 'Available' : 'Out of Stock',
              condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
            })
            .eq('id', materialToDelete.equipment_id);
          
          if (updateError) {
            console.error(`❌ Error updating inhouse equipment ${materialToDelete.equipment_id}:`, updateError);
          } else {
            console.log(`✅ Successfully restored inhouse equipment ${materialToDelete.equipment_id} by ${materialToDelete.quantity}. New quantity: ${updatedQuantity}`);
          }
        } else {
          // Fallback to check equipments table
          console.log(`⚠ Equipment ${materialToDelete.equipment_id} not found in inhouse table, checking equipments table...`);
          const { data: equipmentsData, error: equipmentsError } = await supabase
            .from('equipments')
            .select('quantity')
            .eq('id', materialToDelete.equipment_id)
            .single();
          
          if (!equipmentsError && equipmentsData) {
            const updatedQuantity = equipmentsData.quantity + materialToDelete.quantity;
            const { error: updateError } = await supabase
              .from('equipments')
              .update({
                quantity: updatedQuantity,
                status: updatedQuantity > 0 ? 'Available' : 'Out of Stock'
              })
              .eq('id', materialToDelete.equipment_id);
            
            if (updateError) {
              console.error(`❌ Error updating equipments table for ${materialToDelete.equipment_id}:`, updateError);
            } else {
              console.log(`✅ Successfully restored equipment ${materialToDelete.equipment_id} by ${materialToDelete.quantity}. New quantity: ${updatedQuantity}`);
            }
          } else {
            console.error(`❌ Equipment ${materialToDelete.equipment_id} not found in either inhouse or equipments table`);
          }
        }
      } catch (stockError) {
        console.error(`❌ Error restoring stock for equipment ${materialToDelete.equipment_id}:`, stockError);
      }
    }
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update delivery status for a project
router.put('/projects/:id/delivery-status', async (req, res) => {
  const { id } = req.params;
  const { delivery_status } = req.body;
  try {
    const { data, error } = await supabase
      .from('projects')
      .update({ delivery_status })
      .eq('id', id)
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    res.json({ project: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update project materials with intelligent quantity handling
router.put('/projects/:id/materials', async (req, res) => {
  const { id } = req.params;
  const { materials } = req.body;
  
  console.log('🔍 Debug: Updating materials for project:', id);
  console.log('🔍 Debug: New materials received:', materials);
  
  try {
    // Get current project materials
    const { data: currentMaterials, error: fetchError } = await supabase
      .from('project_materials')
      .select('*')
      .eq('project_id', id);
    
    if (fetchError) {
      console.error('Error fetching current materials:', fetchError);
      return res.status(500).json({ error: fetchError.message });
    }
    
    console.log('🔍 Debug: Current materials in database:', currentMaterials);
    
    // Create a map of current materials by equipment_id for easy lookup
    const currentMaterialsMap = new Map();
    currentMaterials.forEach(material => {
      currentMaterialsMap.set(material.equipment_id, material);
    });
    
    // Create a map of new materials by equipment_id
    const newMaterialsMap = new Map();
    materials.forEach(material => {
      newMaterialsMap.set(material.equipment_id, material);
    });
    
    // Process quantity changes for each equipment
    const equipmentQuantityChanges = new Map();
    
    // Check for materials that were removed or had quantity changes
    for (const [equipmentId, currentMaterial] of currentMaterialsMap) {
      const newMaterial = newMaterialsMap.get(equipmentId);
      
      if (!newMaterial) {
        // Material was removed - restore full quantity
        equipmentQuantityChanges.set(equipmentId, currentMaterial.quantity);
        console.log(`🔄 Material removed for equipment ${equipmentId}, will restore ${currentMaterial.quantity} units`);
      } else if (newMaterial.quantity !== currentMaterial.quantity) {
        // Material quantity changed - adjust by the difference
        const quantityDifference = currentMaterial.quantity - newMaterial.quantity;
        equipmentQuantityChanges.set(equipmentId, quantityDifference);
        console.log(`🔄 Material quantity changed for equipment ${equipmentId}: ${currentMaterial.quantity} → ${newMaterial.quantity} (difference: ${quantityDifference})`);
      }
    }
    
    // Check for new materials that were added
    for (const [equipmentId, newMaterial] of newMaterialsMap) {
      if (!currentMaterialsMap.has(equipmentId)) {
        // New material added - decrement quantity
        equipmentQuantityChanges.set(equipmentId, -newMaterial.quantity);
        console.log(`🔄 New material added for equipment ${equipmentId}, will decrement ${newMaterial.quantity} units`);
      }
    }
    
    // Apply quantity changes to inventory
    console.log('🔄 Starting intelligent stock adjustment...');
    for (const [equipmentId, quantityChange] of equipmentQuantityChanges) {
      try {
        console.log(`🔄 Adjusting stock for equipment ID: ${equipmentId}, change: ${quantityChange}`);
        
        // First check if equipment exists in 'inhouse' table
        const { data: inhouseData, error: inhouseError } = await supabase
          .from('inhouse')
          .select('quantity')
          .eq('id', equipmentId)
          .single();
        
        if (!inhouseError && inhouseData) {
          // Update inhouse table
          const updatedQuantity = Math.max(0, inhouseData.quantity + quantityChange);
          const { error: updateError } = await supabase
            .from('inhouse')
            .update({
              quantity: updatedQuantity,
              status: updatedQuantity > 0 ? 'Available' : 'Out of Stock',
              condition: updatedQuantity > 0 ? 'Active' : 'Inactive'
            })
            .eq('id', equipmentId);
          
          if (updateError) {
            console.error(`❌ Error updating inhouse equipment ${equipmentId}:`, updateError);
          } else {
            console.log(`✅ Successfully adjusted inhouse equipment ${equipmentId} by ${quantityChange}. New quantity: ${updatedQuantity}`);
          }
        } else {
          // Fallback to check equipments table
          console.log(`⚠ Equipment ${equipmentId} not found in inhouse table, checking equipments table...`);
          const { data: equipmentsData, error: equipmentsError } = await supabase
            .from('equipments')
            .select('quantity')
            .eq('id', equipmentId)
            .single();
          
          if (!equipmentsError && equipmentsData) {
            const updatedQuantity = Math.max(0, equipmentsData.quantity + quantityChange);
            const { error: updateError } = await supabase
              .from('equipments')
              .update({
                quantity: updatedQuantity,
                status: updatedQuantity > 0 ? 'Available' : 'Out of Stock'
              })
              .eq('id', equipmentId);
            
            if (updateError) {
              console.error(`❌ Error updating equipments table for ${equipmentId}:`, updateError);
            } else {
              console.log(`✅ Successfully adjusted equipment ${equipmentId} by ${quantityChange}. New quantity: ${updatedQuantity}`);
            }
          } else {
            console.error(`❌ Equipment ${equipmentId} not found in either inhouse or equipments table`);
          }
        }
      } catch (adjustmentError) {
        console.error(`❌ Error adjusting stock for equipment ${equipmentId}:`, adjustmentError);
      }
    }
    
    // Delete all current materials and insert new ones
    for (const material of currentMaterials) {
      await supabase.from('project_materials').delete().eq('id', material.id);
    }
    
    const materialsToInsert = materials.map(material => ({
      ...material,
      project_id: id
    }));
    
    const { data: insertedMaterials, error: insertError } = await supabase
      .from('project_materials')
      .insert(materialsToInsert)
      .select();
    
    if (insertError) {
      console.error('Error inserting new materials:', insertError);
      return res.status(500).json({ error: insertError.message });
    }
    
    console.log('✅ Project materials updated successfully');
    res.json({ materials: insertedMaterials });
  } catch (err) {
    console.error('❌ Error in PUT /projects/:id/materials:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router; 