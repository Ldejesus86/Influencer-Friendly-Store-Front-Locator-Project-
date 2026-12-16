import { ObjectId } from 'mongodb';

import {
    locations,
    users,
    businessAccounts
} from '../config/mongoCollections.js';

import {
    checkId,
    checkString,
    checkChoice,
    checkCoordinates,
    checkAddress,
    checkStringArray,
    checkOperatingHours,
    normalizeBusinessName,
    normalizeAddress
} from '../helpers.js';


export const createLocationIndexes = async () => {
    const locationCollection = await locations();

    await Promise.all([
        locationCollection.createIndex({ geo: '2dsphere' }),

        locationCollection.createIndex(
            { normalizedName: 1, normalizedAddress: 1 },
            {
                unique: true,
                partialFilterExpression: {
                    normalizedName: { $type: 'string' },
                    normalizedAddress: { $type: 'string' }
                }
            }
        ),

        locationCollection.createIndex({ listingStatus: 1 })
    ]);
};

const validateLocationInput = (input) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw 'Location input must be an object';
    }

    const name = checkString(input.name, 'Location name');
    const address = checkAddress(input.address);

    const [longitude, latitude] = checkCoordinates(
        input.coordinates?.longitude,
        input.coordinates?.latitude
    );

    const normalizedName = normalizeBusinessName(name) || name.toLowerCase();

    return {
        name,
        description: checkString(input.description, 'Description'),
        category: checkString(input.category, 'Category'),
        contentCategories: checkStringArray(
            input.contentCategories, 'Content categories'
        ),
        photos: checkStringArray(input.photos, 'Photos'),
        address,
        neighborhood: checkString(input.neighborhood, 'Neighborhood'),
        coordinates: {
            latitude,
            longitude
        },
        geo: {
            type: 'Point',
            coordinates: [longitude, latitude]
        },
        creatorFriendlyAttributes: checkStringArray(
            input.creatorFriendlyAttributes, 'Creator-friendly attributes'
        ),
        operatingHours: checkOperatingHours(input.operatingHours),
        photoPolicy: checkString(input.photoPolicy, 'Photography policy'),
        videoPolicy: checkString(input.videoPolicy, 'Video policy'),
        normalizedName,
        normalizedAddress: normalizeAddress(address)
    };
};

export const createLocation = async (userId, input) => {
    userId = checkId(userId, 'User ID');

    const validatedInput = validateLocationInput(input);

    const userCollection = await users();
    const user = await userCollection.findOne({
        _id: new ObjectId(userId)
    });

    if (user === null) {
        throw 'User not found';
    }

    const locationCollection = await locations();

    const existingLocation = await locationCollection.findOne({
        normalizedName: validatedInput.normalizedName,
        normalizedAddress: validatedInput.normalizedAddress
    });

    if (existingLocation !== null) {
        throw 'A location with this name and address already exists';
    }

    const now = new Date();

    const newLocation = {
        ...validatedInput,
        submittedBy: new ObjectId(userId),
        primaryBusinessAccountId: null,
        listingStatus: 'Pending',
        mergedIntoLocationId: null,
        createdAt: now,
        updatedAt: now
    };

    const insertInfo = await locationCollection.insertOne(newLocation);

    if (!insertInfo.acknowledged || !insertInfo.insertedId) {
        throw 'Could not create location';
    }

    try {
        const updateInfo = await userCollection.updateOne(
            { _id: new ObjectId(userId) },
            { $addToSet: { submittedLocations: insertInfo.insertedId } }
        );

        if (!updateInfo.acknowledged || updateInfo.matchedCount !== 1) {
            throw 'Could not update user submitted locations';
        }
    } catch (error) {
        await locationCollection.deleteOne({
            _id: insertInfo.insertedId
        });

        throw error;
    }

    return {
        ...newLocation,
        _id: insertInfo.insertedId.toString(),
        submittedBy: userId
    };
};

export const getLocationById = async (locationId) => {
    locationId = checkId(locationId, 'Location ID');

    const locationCollection = await locations();

    const location = await locationCollection.findOne({
        _id: new ObjectId(locationId)
    });

    if (location === null) {
        throw 'Location not found';
    }

    return {
        ...location,
        _id: location._id.toString(),
        submittedBy: location.submittedBy?.toString() ?? null,
        primaryBusinessAccountId:
            location.primaryBusinessAccountId?.toString() ?? null,
        mergedIntoLocationId:
            location.mergedIntoLocationId?.toString() ?? null
    };
};

export const getApprovedLocations = async () => {
    const locationCollection = await locations();

    const approvedLocations = await locationCollection
        .find({ listingStatus: 'Approved' })
        .sort({ name: 1 })
        .toArray();

    return approvedLocations.map((location) => ({
        ...location,
        _id: location._id.toString(),
        submittedBy: location.submittedBy?.toString() ?? null,
        primaryBusinessAccountId:
            location.primaryBusinessAccountId?.toString() ?? null,
        mergedIntoLocationId:
            location.mergedIntoLocationId?.toString() ?? null
    }));
};

export const getPendingLocations = async () => {
    const locationCollection = await locations();

    const pendingLocations = await locationCollection
        .find({ listingStatus: 'Pending' })
        .sort({ createdAt: 1 })
        .toArray();

    return pendingLocations.map((location) => ({
        ...location,
        _id: location._id.toString(),
        submittedBy: location.submittedBy?.toString() ?? null,
        primaryBusinessAccountId:
            location.primaryBusinessAccountId?.toString() ?? null,
        mergedIntoLocationId:
            location.mergedIntoLocationId?.toString() ?? null
    }));
};

export const reviewLocation = async (locationId, listingStatus) => {
    locationId = checkId(locationId, 'Location ID');

    listingStatus = checkChoice(
        listingStatus,
        ['Approved', 'Rejected'],
        'Listing status'
    );

    const locationCollection = await locations();

    const updatedLocation = await locationCollection.findOneAndUpdate(
        {
            _id: new ObjectId(locationId),
            listingStatus: 'Pending'
        },
        {
            $set: {
                listingStatus,
                updatedAt: new Date()
            }
        },
        { returnDocument: 'after' }
    );

    if (updatedLocation === null) {
        throw 'Pending location not found';
    }

    return {
        ...updatedLocation,
        _id: updatedLocation._id.toString(),
        submittedBy: updatedLocation.submittedBy?.toString() ?? null,
        primaryBusinessAccountId:
            updatedLocation.primaryBusinessAccountId?.toString() ?? null,
        mergedIntoLocationId:
            updatedLocation.mergedIntoLocationId?.toString() ?? null
    };
};

export const updateBusinessLocation = async (
    businessAccountId, locationId, input
) => {
    businessAccountId = checkId(businessAccountId, 'Business account ID');
    locationId = checkId(locationId, 'Location ID');

    const accountCollection = await businessAccounts();

    const account = await accountCollection.findOne({
        _id: new ObjectId(businessAccountId),
        verificationStatus: 'Verified'
    });

    if (account === null) {
        throw 'Verified business account required';
    }

    const validatedInput = validateLocationInput(input);
    const locationCollection = await locations();

    const existingLocation = await locationCollection.findOne({
        _id: { $ne: new ObjectId(locationId) },
        normalizedName: validatedInput.normalizedName,
        normalizedAddress: validatedInput.normalizedAddress
    });

    if (existingLocation !== null) {
        throw 'A location with this name and address already exists';
    }

    const updatedLocation = await locationCollection.findOneAndUpdate(
        {
            _id: new ObjectId(locationId),
            primaryBusinessAccountId: new ObjectId(businessAccountId),
            listingStatus: 'Approved'
        },
        {
            $set: {
                ...validatedInput,
                updatedAt: new Date()
            }
        },
        { returnDocument: 'after' }
    );

    if (updatedLocation === null) {
        throw 'Approved location not found or ownership access denied';
    }

    return {
        ...updatedLocation,
        _id: updatedLocation._id.toString(),
        submittedBy: updatedLocation.submittedBy?.toString() ?? null,
        primaryBusinessAccountId: businessAccountId,
        mergedIntoLocationId:
            updatedLocation.mergedIntoLocationId?.toString() ?? null
    };
};

export const getManagedLocations = async (businessAccountId) => {
    businessAccountId = checkId(businessAccountId, 'Business account ID');

    const accountCollection = await businessAccounts();

    const account = await accountCollection.findOne({
        _id: new ObjectId(businessAccountId),
        verificationStatus: 'Verified'
    });

    if (account === null) {
        throw 'Verified business account required';
    }

    const locationCollection = await locations();

    const managedLocations = await locationCollection.find({
        primaryBusinessAccountId: new ObjectId(businessAccountId),
        listingStatus: 'Approved'
    }).sort({ name: 1 }).toArray();

    return managedLocations.map((location) => ({
        ...location,
        _id: location._id.toString(),
        submittedBy: location.submittedBy?.toString() ?? null,
        primaryBusinessAccountId: businessAccountId,
        mergedIntoLocationId:
            location.mergedIntoLocationId?.toString() ?? null
    }));
};