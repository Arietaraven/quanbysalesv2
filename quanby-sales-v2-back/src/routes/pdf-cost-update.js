const express = require('express');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const router = express.Router();
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// Configure multer for PDF uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'cost-update-' + uniqueSuffix + '.pdf');
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// Extract equipment data from PDF text
function extractEquipmentData(pdfText) {
  const lines = pdfText.split('\n').filter(line => line.trim());
  const equipmentData = [];
  
  // Enhanced patterns for table-based PDF extraction
  const patterns = [
    // Pattern 1: Equipment name followed by price (most common for tables)
    /^([A-Za-z0-9\s\-\.]+?)\s+([0-9,]+\.?[0-9]*)$/i,
    // Pattern 2: Equipment name with spaces, then price
    /^([A-Za-z0-9\s\-\.]+?)\s{2,}([0-9,]+\.?[0-9]*)$/i,
    // Pattern 3: Price followed by equipment name
    /^([0-9,]+\.?[0-9]*)\s+([A-Za-z0-9\s\-\.]+?)$/i,
    // Pattern 4: Equipment name with brand/model format
    /^([A-Za-z0-9\s\-\.]+?)\s+([A-Za-z0-9\s\-\.]+?)\s+([0-9,]+\.?[0-9]*)$/i,
    // Pattern 5: Handle cases with currency symbols
    /^([A-Za-z0-9\s\-\.]+?)\s+\$?([0-9,]+\.?[0-9]*)$/i,
    // Pattern 6: Handle cases with "X" for unavailable items
    /^([A-Za-z0-9\s\-\.]+?)\s+X$/i
  ];

  let currentBrand = '';
  
  lines.forEach(line => {
    const trimmedLine = line.trim();
    
    // Skip empty lines and headers
    if (!trimmedLine || trimmedLine.toLowerCase().includes('mobo') || 
        trimmedLine.toLowerCase().includes('motherboard') || 
        trimmedLine.toLowerCase().includes('cooler') ||
        trimmedLine.toLowerCase().includes('type')) {
      return;
    }

    // Try to extract brand from lines that might be headers
    if (trimmedLine.includes('MOBO') || trimmedLine.includes('GIGABYTE') || 
        trimmedLine.includes('MSI') || trimmedLine.includes('ASUS') || 
        trimmedLine.includes('ASROCK') || trimmedLine.includes('BIOSTAR') ||
        trimmedLine.includes('Ramsta')) {
      currentBrand = trimmedLine.split(' ')[0]; // Take first word as brand
      return;
    }

    patterns.forEach(pattern => {
      const match = trimmedLine.match(pattern);
      if (match) {
        if (match.length === 3) {
          // Pattern 1, 2, 5: Equipment name + price
          const [, equipmentName, priceStr] = match;
          const price = parseFloat(priceStr.replace(/,/g, ''));
          
          if (!isNaN(price) && price > 0) {
            // Extract model from equipment name
            const model = equipmentName.trim();
            const brand = currentBrand || 'Unknown';
            
            equipmentData.push({
              model: model,
              brand: brand,
              supplier_cost: price,
              extracted_from: trimmedLine
            });
          }
        } else if (match.length === 4) {
          // Pattern 4: Brand + Model + Price
          const [, brand, model, priceStr] = match;
          const price = parseFloat(priceStr.replace(/,/g, ''));
          
          if (!isNaN(price) && price > 0) {
            equipmentData.push({
              model: model.trim(),
              brand: brand.trim(),
              supplier_cost: price,
              extracted_from: trimmedLine
            });
          }
        } else if (match.length === 3 && match[2] === 'X') {
          // Pattern 6: Equipment with X (unavailable)
          const [, equipmentName] = match;
          const model = equipmentName.trim();
          const brand = currentBrand || 'Unknown';
          
          // Don't add unavailable items, but log them
          console.log(`Unavailable item: ${brand} ${model}`);
        }
      }
    });
  });

  return equipmentData;
}

// Match extracted data with existing equipment
async function matchEquipmentData(extractedData) {
  const matchedData = [];
  const unmatchedData = [];

  for (const item of extractedData) {
    try {
      // Clean up the model name for better matching
      const cleanModel = item.model.replace(/\s+/g, ' ').trim();
      const cleanBrand = item.brand.replace(/\s+/g, ' ').trim();
      
      // Try multiple matching strategies
      let matchingEquipment = [];
      
      // Strategy 1: Exact model match
      let { data: exactMatches, error: exactError } = await supabase
        .from('equipments')
        .select('*')
        .ilike('model', cleanModel);
      
      if (!exactError && exactMatches && exactMatches.length > 0) {
        matchingEquipment = exactMatches;
      } else {
        // Strategy 2: Partial model match
        let { data: partialMatches, error: partialError } = await supabase
          .from('equipments')
          .select('*')
          .or(`model.ilike.%${cleanModel}%,model.ilike.${cleanModel}%`);
        
        if (!partialError && partialMatches && partialMatches.length > 0) {
          matchingEquipment = partialMatches;
        } else {
          // Strategy 3: Brand + model combination
          let { data: brandModelMatches, error: brandModelError } = await supabase
            .from('equipments')
            .select('*')
            .or(`brand.ilike.%${cleanBrand}%,model.ilike.%${cleanModel}%`);
          
          if (!brandModelError && brandModelMatches && brandModelMatches.length > 0) {
            matchingEquipment = brandModelMatches;
          }
        }
      }

      if (matchingEquipment.length > 0) {
        matchedData.push({
          ...item,
          matched_equipment: matchingEquipment,
          match_confidence: matchingEquipment.length === 1 ? 'high' : 'medium'
        });
      } else {
        unmatchedData.push({
          ...item,
          matched_equipment: [],
          match_confidence: 'none'
        });
      }
    } catch (error) {
      console.error('Error matching equipment:', error);
      unmatchedData.push({
        ...item,
        matched_equipment: [],
        match_confidence: 'none'
      });
    }
  }

  return { matchedData, unmatchedData };
}

// Upload and process PDF
router.post('/upload', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }

    const pdfBuffer = fs.readFileSync(req.file.path);
    const pdfData = await pdfParse(pdfBuffer);
    
    // Extract equipment data from PDF text
    const extractedData = extractEquipmentData(pdfData.text);
    
    // Match with existing equipment
    const { matchedData, unmatchedData } = await matchEquipmentData(extractedData);

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      success: true,
      data: {
        extracted_count: extractedData.length,
        matched_count: matchedData.length,
        unmatched_count: unmatchedData.length,
        matched_data: matchedData,
        unmatched_data: unmatchedData,
        pdf_text_preview: pdfData.text.substring(0, 500) + '...'
      }
    });

  } catch (error) {
    console.error('PDF processing error:', error);
    res.status(500).json({ error: 'Failed to process PDF file' });
  }
});

// Preview cost updates before applying
router.post('/preview', async (req, res) => {
  try {
    const { updates } = req.body;
    
    if (!Array.isArray(updates)) {
      return res.status(400).json({ error: 'Invalid updates format' });
    }

    const previewData = [];
    
    for (const update of updates) {
      const { equipment_id, new_supplier_cost } = update;
      
      // Get current equipment data
      const { data: equipment, error } = await supabase
        .from('equipments')
        .select('*')
        .eq('id', equipment_id)
        .single();

      if (!error && equipment) {
        previewData.push({
          equipment_id,
          current_data: {
            name: equipment.name,
            model: equipment.model,
            brand: equipment.brand,
            supplier_cost: equipment.supplier_cost
          },
          new_data: {
            supplier_cost: new_supplier_cost
          },
          changes: {
            supplier_cost_change: new_supplier_cost - equipment.supplier_cost,
            supplier_cost_percentage: ((new_supplier_cost - equipment.supplier_cost) / equipment.supplier_cost * 100).toFixed(2)
          }
        });
      }
    }

    res.json({
      success: true,
      data: previewData
    });

  } catch (error) {
    console.error('Preview error:', error);
    res.status(500).json({ error: 'Failed to generate preview' });
  }
});

// Apply cost updates
router.post('/apply', async (req, res) => {
  try {
    const { updates, update_reason } = req.body;
    
    if (!Array.isArray(updates)) {
      return res.status(400).json({ error: 'Invalid updates format' });
    }

    const results = [];
    const timestamp = new Date().toISOString();

    for (const update of updates) {
      const { equipment_id, new_supplier_cost } = update;
      
      try {
        // Update equipment supplier cost
        const { data: updatedEquipment, error: updateError } = await supabase
          .from('equipments')
          .update({ supplier_cost: new_supplier_cost })
          .eq('id', equipment_id)
          .select()
          .single();

        if (updateError) {
          throw new Error(updateError.message);
        }

        // Add to cost history
        const { error: historyError } = await supabase
          .from('equipment_cost_history')
          .insert({
            equipment_id,
            supplier_cost: new_supplier_cost,
            srp: updatedEquipment.srp, // Include SRP from current equipment
            date_updated: timestamp,
            entry_type: 'pdf_bulk_update',
            supplier: updatedEquipment.supplier
          });

        if (historyError) {
          console.error('History insert error:', historyError);
        }

        results.push({
          equipment_id,
          success: true,
          message: 'Updated successfully'
        });

      } catch (error) {
        results.push({
          equipment_id,
          success: false,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      data: {
        total_updates: updates.length,
        successful_updates: results.filter(r => r.success).length,
        failed_updates: results.filter(r => !r.success).length,
        results
      }
    });

  } catch (error) {
    console.error('Apply updates error:', error);
    res.status(500).json({ error: 'Failed to apply updates' });
  }
});

// Get cost update history
router.get('/history', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const { data: history, error: historyError } = await supabase
      .from('equipment_cost_history')
      .select(`
        *,
        equipments (
          name,
          model,
          brand
        )
      `)
      .eq('entry_type', 'pdf_bulk_update')
      .order('date_updated', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1);

    if (historyError) {
      throw new Error(historyError.message);
    }

    const { count: total, error: countError } = await supabase
      .from('equipment_cost_history')
      .select('*', { count: 'exact', head: true })
      .eq('entry_type', 'pdf_bulk_update');

    if (countError) {
      throw new Error(countError.message);
    }

    res.json({
      success: true,
      data: {
        history: history || [],
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: total || 0,
          pages: Math.ceil((total || 0) / limit)
        }
      }
    });

  } catch (error) {
    console.error('History error:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

module.exports = router; 