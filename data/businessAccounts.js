import { ObjectId } from 'mongodb';
import { businessAccounts, users } from '../config/mongoCollections.js';
import { checkId, checkString, checkChoice } from '../helpers.js';

export const createBusinessAccountIndexes = async () => {
    const businessCollection = await businessAccounts();

    await businessCollection.createIndex(
        { userId: 1 },
        { unique: true }
    );
};

export const createBusinessAccount = async (userId, businessName) => {
    userId = checkId(userId, 'User ID');
    businessName = checkString(businessName, 'Business name');

    const userCollection = await users();
    const user = await userCollection.findOne({
        _id: new ObjectId(userId)
    });

    if (user === null) {
        throw 'User not found';
    }

    if (user.role !== 'business') {
        throw 'Only business users can create business accounts';
    }

    const businessCollection = await businessAccounts();

    const existingAccount = await businessCollection.findOne({
        userId: new ObjectId(userId)
    });

    if (existingAccount !== null) {
        throw 'User already has a business account';
    }

    const newAccount = {
        userId: new ObjectId(userId),
        businessName,
        verificationStatus: 'Pending',
        managedLocationIds: [],
        createdAt: new Date(),
        updatedAt: new Date()
    };

    const insertInfo = await businessCollection.insertOne(newAccount);

    if (!insertInfo.acknowledged || !insertInfo.insertedId) {
        throw 'Could not create business account';
    }

    return {
        ...newAccount,
        _id: insertInfo.insertedId.toString(),
        userId
    };
};

export const getBusinessAccountByUserId = async (userId) => {
    userId = checkId(userId, 'User ID');

    const businessCollection = await businessAccounts();

    const account = await businessCollection.findOne({
        userId: new ObjectId(userId)
    });

    if (account === null) {
        return null;
    }

    return {
        ...account,
        _id: account._id.toString(),
        userId: account.userId.toString(),
        managedLocationIds: account.managedLocationIds.map(
            (id) => id.toString()
        )
    };
};


export const getBusinessAccountById = async (businessAccountId) => {
    businessAccountId = checkId(businessAccountId, 'Business account ID');

    const businessCollection = await businessAccounts();

    const account = await businessCollection.findOne({
        _id: new ObjectId(businessAccountId)
    });

    if (account === null) {
        throw 'Business account not found';
    }

    return {
        ...account,
        _id: account._id.toString(),
        userId: account.userId.toString(),
        managedLocationIds: account.managedLocationIds.map(
            (id) => id.toString()
        )
    };
};

export const getPendingBusinessAccounts = async () => {
    const businessCollection = await businessAccounts();

    const pendingAccounts = await businessCollection
        .find({ verificationStatus: 'Pending' })
        .sort({ createdAt: 1 })
        .toArray();

    return pendingAccounts.map((account) => ({
        ...account,
        _id: account._id.toString(),
        userId: account.userId.toString(),
        managedLocationIds: account.managedLocationIds.map(
            (id) => id.toString()
        )
    }));
};


export const reviewBusinessAccount = async (
    businessAccountId,
    verificationStatus
) => {
    businessAccountId = checkId(
        businessAccountId,
        'Business account ID'
    );

    verificationStatus = checkChoice(
        verificationStatus,
        ['Verified', 'Rejected'],
        'Verification status'
    );

    const businessCollection = await businessAccounts();

    const updatedAccount = await businessCollection.findOneAndUpdate(
        {
            _id: new ObjectId(businessAccountId),
            verificationStatus: 'Pending'
        },
        {
            $set: {
                verificationStatus,
                updatedAt: new Date()
            }
        },
        { returnDocument: 'after' }
    );

    if (updatedAccount === null) {
        throw 'Pending business account not found';
    }

    return {
        ...updatedAccount,
        _id: updatedAccount._id.toString(),
        userId: updatedAccount.userId.toString(),
        managedLocationIds: updatedAccount.managedLocationIds.map(
            (id) => id.toString()
        )
    };
};