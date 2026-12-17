import { MongoClient } from 'mongodb'; 
//used to establish DB connectivity
import { mongoConfig } from './settings.js'; 
//importing environment-base DB configuration

let _connection = undefined; //used to store established MongoDB client
let _db = undefined; //will use to store DB instance


export const dbConnection = async () => {
    if(!_connection)
    {
        _connection = await MongoClient.connect('mongodb://127.0.0.1:27017/'); 
        //waits for established mongoDB connection 
        _db = _connection.db(mongoConfig.database);
        //retrieves configured database instance
    }

    return _db; //returning database instance via promise
}; 


export const closeConnection = async () => {
    if(_connection)
    {
        await _connection.close(); 
        //waiting for MongoDB connection closure
        _connection = undefined; 
        //resetting the cached MongoClient instance
        _db = undefined; 
        //resets the cached database instance
    }
};
