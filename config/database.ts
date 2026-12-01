import { Sequelize } from "sequelize";
import dotenv from "dotenv";
import config from "./config";
dotenv.config();

const sequelize = config.database.url
  ? new Sequelize(config.database.url, {
      dialect: "postgres",
      logging: config.database.logging,
      dialectOptions: {
        ssl: { require: true, rejectUnauthorized: false },
      },
    })
  : new Sequelize(config.database.databaseName, config.database.user, config.database.password, {
      host: config.database.host,
      port: config.database.port,
      dialect: "postgres",
      logging: config.database.logging,
    });

export const initializeDatabase = async (): Promise<{ success: boolean; error?: any }> => {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });
    console.info("Connection to the database has been established successfully.");
    return { success: true };
  } catch (error) {
    console.error("Unable to connect to the database:", error);
    return { success: false, error };
  }
};

export default sequelize;
