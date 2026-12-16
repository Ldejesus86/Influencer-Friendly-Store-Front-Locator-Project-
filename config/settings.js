import 'dotenv/config'; //loading enviornment variables defined in .env file

export const mongoConfig = {
    serverUrl: 'mongodb://127.0.0.1:27017/', 
    //storing mongoDB connection UR
    database: 'influencer_storefront_locator'
    //storing configured database name
}; 