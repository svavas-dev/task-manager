
const  Sequelize  = require('sequelize');
require('dotenv').config();
const sequelize
    = new Sequelize
    ('sthitih_TMS_db', 'root', 'nitya@dixit', {
    host: 'localhost',
    dialect: 'mysql',
    logging: false,
    pool: {
        max: 30,
        min: 0,
        acquire: 30000,
        idle: 10000
    }
 
});
   sequelize.authenticate()
  .then(() => console.log(' MySQL connection successful'))
  .catch(err => console.error(' MySQL connection failed:', err));
module.exports = sequelize ;