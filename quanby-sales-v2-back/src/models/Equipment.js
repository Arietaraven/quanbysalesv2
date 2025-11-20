module.exports = (sequelize, DataTypes) => {
  const Equipment = sequelize.define('Equipment', {
    name: { type: DataTypes.STRING, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    brand: { type: DataTypes.STRING },
    model: { type: DataTypes.STRING },
    status: { type: DataTypes.STRING, defaultValue: 'available' }
  });
  Equipment.associate = models => {
    Equipment.hasMany(models.BorrowedItem, { foreignKey: 'equipment_id' });
  };
  return Equipment;
}; 