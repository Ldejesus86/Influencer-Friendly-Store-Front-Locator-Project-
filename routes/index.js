import reviewRoutes from './reviews.js';
import ratingRoutes from './ratings.js';
import authRoutes from './auth.js';
import adminRoutes from './admin.js';
import businessRoutes from './business.js';
import locationRoutes from './locations.js';

const constructorMethod = (app) => {
    app.get('/', (req,res) => {
        //registering homepage GET route
        return res.render('home', {
            title: 'Social Experiment'
            //renders the homepage template with supplied data
        });
    });

    app.use('/locations', reviewRoutes);
    app.use('/locations', ratingRoutes);
    app.use('/locations', locationRoutes);
    app.use('/', authRoutes);
    app.use('/admin', adminRoutes);
    app.use('/business', businessRoutes);

    app.use((req,res) => {
        //registering fallback middleware for unmatched requests
        return res.status(404).send('Page Not Found');
    });
};

export default constructorMethod;
//making configuration function available to app.js
