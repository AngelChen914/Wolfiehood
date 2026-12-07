/**
 * app.ts
 *
 * Builds the Express application without starting it. server.ts starts it for
 * real, and the tests hand it straight to supertest, which is why building and
 * listening are kept apart.
 *
 * CHAIN OF RESPONSIBILITY
 * -----------------------
 * Every request travels down the app.use() calls below, in order. Each link
 * either answers the request or calls next() to hand it on:
 *
 *   requestLogger    notes the request, always passes it on
 *   express.json()   turns a JSON body into req.body, or passes on an error
 *   cookieParser()   turns the Cookie header into req.cookies
 *   /api/auth        register, log in and log out, open to anybody
 *   authenticate     stops any request without a valid token with a 401
 *   /api/users       the logged in user's own account
 *   /api/lists       the logged in user's own lists
 *   notFound         reached only if nothing above answered
 *   errorHandler     reached whenever anything above passed on an error
 *
 * The order is the behavior. Everything mounted after authenticate is
 * protected simply by being after it; move /api/lists above it and every
 * user's lists are open to the world.
 */
import express from 'express';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import stockRoutes from './routes/marketRoutes';
import trendingRoutes from './routes/trendingRoutes';
import portfolioRoutes from './routes/portfolioRoutes';
import commentRoutes from './routes/commentRoutes';
import investorRoutes from './routes/investorRoutes';
import { requestLogger } from './middleware/requestLogger';
import { errorHandler, notFound } from './middleware/errorHandlers';
import { optionalAuthenticate } from './middleware/authenticate';
import recommendationListRoutes from './routes/recommendationListRoutes';

export function createApp({ logRequests = true } = {}) {
    const app = express();

    if (logRequests) app.use(requestLogger);
    app.use(express.json());
    app.use(cookieParser());

    app.use('/api', (_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    app.use('/api/auth', authRoutes);
    app.use('/api',stockRoutes);
    app.use('/api/users', userRoutes);
    app.use('/api/trending', trendingRoutes);
    app.use('/api', portfolioRoutes);
    app.use('/api/lists', optionalAuthenticate, recommendationListRoutes);
    app.use('/api', commentRoutes);
    app.use('/api/investors', investorRoutes);

    app.use(notFound);
    app.use(errorHandler);

    return app;
}
