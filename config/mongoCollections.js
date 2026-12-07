import { dbConnection } from './mongoConnection.js'; 

const getCollection = (collectionName) => {
    let _collection = undefined; 
    //stores cached collection reference

    return async() => {
        //returning asynchronous inner function
        if(!_collection)
        {
            const db = await dbConnection(); 
            //retrieves database instance
            _collection = db.collection(collectionName); 
            //obtains specified collection reference
        }

        return _collection; 
    }; 
}; 


export const businessAccounts = getCollection('businessAccounts');
export const businessClaims = getCollection('businessClaims');
export const administrators = getCollection('administrators');
export const locations = getCollection('locations');
export const ratings = getCollection('ratings');
export const collaborations = getCollection('collaborations');
export const locationInteractions = getCollection('locationInteractions');
export const locationScores = getCollection('locationScores');
export const users = getCollection('users');
export const reviews = getCollection('reviews');
export const comments = getCollection('comments');
export const reviewLikes = getCollection('reviewLikes');