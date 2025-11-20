module.exports = (sequelize, DataTypes) => {
  const EquipmentMovement = sequelize.define('EquipmentMovement', {
    equipment_id: { type: DataTypes.INTEGER, allowNull: false },
    movement_type: { type: DataTypes.STRING, allowNull: false },
    borrow_request_id: { type: DataTypes.INTEGER },
    movement_date: { type: DataTypes.DATE, allowNull: false },
    employee_id: { type: DataTypes.STRING },
    status: { type: DataTypes.STRING },
    project_id: { type: DataTypes.INTEGER, allowNull: true }
  });
  EquipmentMovement.associate = models => {
    EquipmentMovement.belongsTo(models.Equipment, { foreignKey: 'equipment_id' });
    EquipmentMovement.belongsTo(models.BorrowRequest, { foreignKey: 'borrow_request_id' });
  };
  return EquipmentMovement;
}; 