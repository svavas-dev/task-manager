const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Document = sequelize.define("Document", {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },

  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  fileUrl: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  mimeType: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  fileSize: {
    type: DataTypes.INTEGER, // bytes
    allowNull: false,
  },

  /* 👤 METADATA */
  uploadedBy: {
    type: DataTypes.STRING,
    allowNull: false,
  },

  /* 🔗 LINKING */
  projectId: {
    type: DataTypes.STRING,
    allowNull: true,  // file can exist before linking
  },

  taskId: {
    type: DataTypes.UUID,
    allowNull: true,
  },

}, {
  tableName: "documents",
  timestamps: true, // gives createdAt = upload date
});

module.exports = Document;
