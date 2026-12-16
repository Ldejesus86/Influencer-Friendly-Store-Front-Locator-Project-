import express from 'express';
import 'dotenv/config'; //loading enviornment variables from .env
import { engine } from 'express-handlebars';
import session from 'express-session';
import configRoutes from './routes/index.js';
import { ensureIndexes } from './config/mongoIndexes.js';
import { engine } from 'express-handlebars'; 
import session from 'express-session'; 
import configRoutes from './routes/index.js'; 
import { createRatingIndexes } from './data/ratings.js';
import { createTrendingIndexes } from './data/trendingIndexes.js';
import { startScoreRefreshJob } from './jobs/scoreRefreshJob.js';
import trendingPageRoutes from './routes/trendingPage.js';
import devTrendingRoutes from './routes/devTrending.js';
import { createUserIndexes } from './data/users.js';
import { createReviewIndexes } from './data/reviews.js';
import { createReviewCommentIndexes } from './data/reviewComments.js';
import { createReviewLikeIndexes } from './data/reviewLikes.js';

const app = express();

const PORT = process.env.PORT || 3000;
//retrieving the configured port
//"|| 3000" providing fallback port if the configured value is falsy

app.engine('handlebars', engine({defaultLayout: 'main'}));
//registers the handlebars template engine with express and
//establishes main.handlebars as default page layout
app.set('view engine', 'handlebars');
//configuring express applicating setting
//'view engine' specifies the default template engine for rendering views

app.use('/public', express.static('public'));
//configuring express app to serve static CSS, client side javascript, and image files


app.use(express.json());
//configuring express app to process incoming JSON data
app.use(express.urlencoded({extended: true}));
//configuring express to process inctoming HTML for submission data
//extended:true supports parsing nested objects and more complex
//structures in URL encoded data
//both parsing middleware functions make the parsed data accessible
//through req.body when the incoming request has the corresponding content-type


app.use(
    session({
        name: 'SocialExperimentAuthState',
        //custom name for session ID cookie
        secret: process.env.SESSION_SECRET || 'dev_secret_key',
        //signs the session ID cookie using our enviornment variable
        resave: false,
        //avoids unnecessarily saving unchanged sessions
        saveUninitialized: false,
        //prevents saving new, unmodified sessions
        cookie: {
            httpOnly: true,
            //prevents client-side JavaScript from accessing the cookie
            secure: false,
            //permits cookies over local HTTP connections
            sameSite: 'lax'
            //restricts cookings on certain cross-site requests
        }
    })
);

// Makes the loggedin user available in every Handlebars template
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    next();
});

app.use('/trending', trendingPageRoutes);
app.use('/dev-trending', devTrendingRoutes);
configRoutes(app); 

await ensureIndexes();
await createUserIndexes();
await createRatingIndexes();
await createReviewIndexes();
await createReviewCommentIndexes();
await createReviewLikeIndexes();
await createTrendingIndexes();

app.listen(PORT, () => {
    console.log('Server is running');
    console.log(`Application available at http://localhost:${PORT}`);
    startScoreRefreshJob();
}); 




