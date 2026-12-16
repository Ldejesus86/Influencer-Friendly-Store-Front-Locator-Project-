import ratingRoutes from './ratings.js';
import devLoginRoutes from './devLogin.js'; //TEMPORARY: remove when real login exists
// import locationRoutes from './locations.js';

const constructorMethod = (app) => {
    app.get('/', (req,res) => {
        //registering homepage GET route
        return res.render('home', {
            title: 'Social Experiment'
            //renders the homepage template with supplied data
        });
    });

    app.use('/locations', ratingRoutes);
    app.use('/dev-login', devLoginRoutes); //TEMPORARY: remove when real login exists

    app.use((req,res) => {
        //registering fallback middleware for unmatched requests
        return res.status(404).send('Page Not Found');
    });
    // app.use('/locations', locationRoutes);
    app.use('/locations', ratingRoutes);
};

export default constructorMethod;
//making configuration function available to app.js
