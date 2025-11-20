# PDF Price List Upload Feature

## Overview

The PDF Price List Upload feature allows inventory managers to automatically update equipment costs by uploading PDF price lists from suppliers. The system intelligently matches equipment in your inventory with items in the PDF and updates the costs accordingly.

## Features

- **Drag & Drop Upload**: Easy PDF file upload with drag-and-drop support
- **Intelligent Matching**: Uses brand/model matching algorithms to identify equipment
- **Preview Before Update**: Review all matches and changes before applying updates
- **Selective Updates**: Choose which items to update individually or in bulk
- **Match Quality Scoring**: Shows confidence level for each match
- **Cost Change Visualization**: Clear display of price changes with percentages
- **Unmatched Items Report**: Shows items that couldn't be matched for manual review

## How to Use

### 1. Access the Feature
- Navigate to "Price List Upload" in the sidebar menu
- The feature is available to all authenticated users

### 2. Upload PDF
- Drag and drop a PDF file onto the upload area, or click "Browse Files"
- Supported format: PDF files only
- Maximum file size: 50MB

### 3. Process the PDF
- Click "Process PDF" to analyze the file
- The system will extract price data and match it with your inventory
- Processing time depends on PDF size and complexity

### 4. Review Matches
- View summary statistics showing total items found and matched
- Review each match with:
  - Current vs new costs
  - Price change percentages
  - Match quality score
  - Original PDF line for verification

### 5. Apply Updates
- Select individual items or use "Select All"
- Review the changes carefully
- Click "Apply Updates" to save the changes
- The system will update both supplier cost and SRP (with 20% markup)

## PDF Format Requirements

The system recognizes several common price list formats:

### Format 1: Brand - Model - Price
```
Dell - Latitude 5520 - ₱45,000
HP - EliteBook 840 - ₱52,500
```

### Format 2: Brand Model Price
```
Dell Latitude 5520 ₱45,000
HP EliteBook 840 ₱52,500
```

### Format 3: Model Price
```
Latitude 5520 ₱45,000
EliteBook 840 ₱52,500
```

## Matching Algorithm

The system uses a sophisticated matching algorithm that:

1. **Brand Matching**: Compares equipment brands with PDF brands
2. **Model Matching**: Matches equipment models with PDF models
3. **Name Matching**: Falls back to equipment name matching
4. **Similarity Scoring**: Uses Levenshtein distance for fuzzy matching
5. **Quality Threshold**: Only accepts matches with 60%+ confidence

## Match Quality Levels

- **Excellent (90%+)**: High confidence match
- **Very Good (80-89%)**: Good confidence match
- **Good (70-79%)**: Acceptable confidence match
- **Fair (60-69%)**: Lower confidence, review carefully

## Safety Features

- **Preview Mode**: All changes are previewed before application
- **Selective Updates**: Choose which items to update
- **Original Data Preservation**: Original PDF lines are shown for verification
- **Error Handling**: Failed updates are reported separately
- **Audit Trail**: All changes are logged with timestamps

## Technical Details

### Backend Processing
- Uses `pdf-parse` library for PDF text extraction
- Regex patterns for price data extraction
- Fuzzy string matching for equipment identification
- Batch update processing for efficiency

### Frontend Features
- Real-time progress indicators
- Responsive design for mobile devices
- Interactive data tables with sorting
- Visual feedback for all user actions

## Troubleshooting

### Common Issues

1. **No Matches Found**
   - Check if PDF format matches supported patterns
   - Verify equipment names/brands in your inventory
   - Try different PDF formats from supplier

2. **Low Match Quality**
   - Review brand/model naming consistency
   - Check for typos or abbreviations
   - Consider manual updates for critical items

3. **Processing Errors**
   - Ensure PDF is not password protected
   - Check file size (max 50MB)
   - Verify PDF contains text (not just images)

### Best Practices

1. **Before Upload**
   - Verify PDF contains clear price information
   - Ensure equipment names are consistent
   - Test with a small sample first

2. **During Review**
   - Check match quality scores
   - Verify price changes are reasonable
   - Review unmatched items for manual updates

3. **After Update**
   - Verify changes in equipment list
   - Check cost history for audit trail
   - Update any related project materials if needed

## Support

For technical support or feature requests, please contact your system administrator or development team.

## Future Enhancements

Planned improvements include:
- Support for Excel/CSV price lists
- Advanced OCR for image-based PDFs
- Bulk supplier cost history
- Automated price change notifications
- Integration with supplier APIs 