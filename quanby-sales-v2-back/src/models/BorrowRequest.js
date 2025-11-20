module.exports = (sequelize, DataTypes) => {
  const BorrowRequest = sequelize.define('BorrowRequest', {
    user_id: { type: DataTypes.STRING, allowNull: false },
    borrower_name: { type: DataTypes.STRING, allowNull: false },
    borrower_department: { type: DataTypes.STRING },
    borrower_contact: { type: DataTypes.STRING },
    borrower_email: { type: DataTypes.STRING },
    borrow_date: { type: DataTypes.DATEONLY, allowNull: false },
    return_date: { type: DataTypes.DATEONLY, allowNull: false },
    purpose: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: 'borrowed' }
  });
  BorrowRequest.associate = models => {
    BorrowRequest.hasMany(models.BorrowedItem, { foreignKey: 'borrow_request_id' });
  };
  return BorrowRequest;
}; 