module.exports = (sequelize, DataTypes) => {
  const BorrowedItem = sequelize.define('BorrowedItem', {
    borrow_request_id: { type: DataTypes.INTEGER, allowNull: false },
    equipment_id: { type: DataTypes.INTEGER, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 }
  });
  BorrowedItem.associate = models => {
    BorrowedItem.belongsTo(models.BorrowRequest, { foreignKey: 'borrow_request_id' });
    BorrowedItem.belongsTo(models.Equipment, { foreignKey: 'equipment_id' });
  };
  return BorrowedItem;
}; 