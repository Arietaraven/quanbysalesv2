const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');
const fs = require('fs');

// You can adjust these DB credentials as needed
const sequelize = new Sequelize(
  process.env.DB_NAME || 'your_db',
  process.env.DB_USER || 'your_user',
  process.env.DB_PASS || 'your_pass',
  {
    host: process.env.DB_HOST || 'localhost',
    dialect: 'postgres',
    logging: false,
  }
);

const db = {};

// Dynamically import all model files in this directory
fs.readdirSync(__dirname)
  .filter(file => file !== 'index.js' && file.endsWith('.js'))
  .forEach(file => {
    const model = require(path.join(__dirname, file))(sequelize, DataTypes);
    db[model.name] = model;
  });

// Run model associations if defined
Object.keys(db).forEach(modelName => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db; 