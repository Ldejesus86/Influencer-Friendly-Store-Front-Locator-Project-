import 'dotenv/config'; //loading enviornment variables defined in .env file

export const mongoConfig = {
    serverUrl: process.env.MONGO_URI, 
    //storing mongoDB connection UR
    database: process.env.MONGO_DB_NAME
    //storing configured database name
}; 
