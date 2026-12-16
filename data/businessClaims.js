
import { ObjectId } from 'mongodb';
import {
    businessClaims,
    businessAccounts,
    locations
} from '../config/mongoCollections.js';
import {
    checkId,
    checkString,
    checkChoice
} from '../helpers.js';
import { getAdminById } from './administrators.js';


export const createBusinessClaimIndexes = async () => {
    const claimCollection = await businessClaims();

    await Promise.all([
        claimCollection.createIndex(
            { businessAccountId: 1, createdAt: -1 }
        ),

        claimCollection.createIndex(
            { locationId: 1, claimStatus: 1 }
        ),

        // Prevent multiple pending claims for the same
        // business account and location.
        claimCollection.createIndex(
            { businessAccountId: 1, locationId: 1 },
            {
                unique: true,
                partialFilterExpression: {
                    claimStatus: 'Pending'
                }
            }
        )
    ]);
};


export const createBusinessClaim = async (
    businessAccountId,
    locationId,
    applicantName,
    relationshipToBusiness,
    businessEmail,
    supportingDocuments = []
) => {
    businessAccountId = checkId(
        businessAccountId,
        'Business account ID'
    );

    locationId = checkId(locationId, 'Location ID');

    applicantName = checkString(applicantName, 'Applicant name');

    relationshipToBusiness = checkString(
        relationshipToBusiness,
        'Relationship to business'
    );

    businessEmail = checkString(businessEmail, 'Business email');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)) {
        throw 'Business email is invalid';
    }

    if (!Array.isArray(supportingDocuments)) {
        throw 'Supporting documents must be an array';
    }

    supportingDocuments = supportingDocuments.map((document, index) =>
        checkString(document, `Supporting document ${index + 1}`)
    );

    const accountCollection = await businessAccounts();

    const account = await accountCollection.findOne({
        _id: new ObjectId(businessAccountId)
    });

    if (account === null) {
        throw 'Business account not found';
    }

    if (account.verificationStatus !== 'Verified') {
        throw 'Business account must be verified before submitting ownership claims';
    }

    const locationCollection = await locations();

    const location = await locationCollection.findOne({
        _id: new ObjectId(locationId)
    });

    if (location === null) {
        throw 'Location not found';
    }

    if (location.primaryBusinessAccountId) {
        throw 'Location already has an approved business owner';
    }

    if (location.listingStatus !== 'Approved') {
        throw 'Only approved locations can be claimed';
    }

    const claimCollection = await businessClaims();

    const existingClaim = await claimCollection.findOne({
        businessAccountId: new ObjectId(businessAccountId),
        locationId: new ObjectId(locationId),
        claimStatus: 'Pending'
    });

    if (existingClaim !== null) {
        throw 'A pending ownership claim already exists for this location';
    }

    const newClaim = {
        businessAccountId: new ObjectId(businessAccountId),
        locationId: new ObjectId(locationId),
        applicantName,
        relationshipToBusiness,
        businessEmail,
        supportingDocuments,
        claimStatus: 'Pending',
        reviewedBy: null,
        reviewNotes: null,
        createdAt: new Date(),
        reviewedAt: null
    };

    const insertInfo = await claimCollection.insertOne(newClaim);

    if (!insertInfo.acknowledged || !insertInfo.insertedId) {
        throw 'Could not create business ownership claim';
    }

    return {
        ...newClaim,
        _id: insertInfo.insertedId.toString(),
        businessAccountId,
        locationId
    };
};


export const getPendingBusinessClaims = async () => {
    const claimCollection = await businessClaims();

    const pendingClaims = await claimCollection
        .find({ claimStatus: 'Pending' })
        .sort({ createdAt: 1 })
        .toArray();

    return pendingClaims.map((claim) => ({
        ...claim,
        _id: claim._id.toString(),
        businessAccountId: claim.businessAccountId.toString(),
        locationId: claim.locationId.toString(),
        reviewedBy: claim.reviewedBy
            ? claim.reviewedBy.toString()
            : null
    }));
};


export const getBusinessClaimById = async (businessClaimId) => {
    businessClaimId = checkId(
        businessClaimId,
        'Business claim ID'
    );

    const claimCollection = await businessClaims();

    const claim = await claimCollection.findOne({
        _id: new ObjectId(businessClaimId)
    });

    if (claim === null) {
        throw 'Business claim not found';
    }

    return {
        ...claim,
        _id: claim._id.toString(),
        businessAccountId: claim.businessAccountId.toString(),
        locationId: claim.locationId.toString(),
        reviewedBy: claim.reviewedBy
            ? claim.reviewedBy.toString()
            : null
    };
};

export const reviewBusinessClaim = async (
    businessClaimId,
    adminId,
    claimStatus,
    reviewNotes = null
) => {
    businessClaimId = checkId(businessClaimId, 'Business claim ID');
    adminId = checkId(adminId, 'Administrator ID');

    claimStatus = checkChoice(
        claimStatus,
        ['Approved', 'Rejected'],
        'Claim status'
    );

    if (reviewNotes !== null) {
        reviewNotes = checkString(reviewNotes, 'Review notes');
    }

    await getAdminById(adminId);

    const claimCollection = await businessClaims();
    const accountCollection = await businessAccounts();
    const locationCollection = await locations();

    const claimId = new ObjectId(businessClaimId);

    const claim = await claimCollection.findOne({
        _id: claimId,
        claimStatus: 'Pending'
    });

    if (claim === null) {
        throw 'Pending business claim not found';
    }

    const reviewData = {
        claimStatus,
        reviewedBy: new ObjectId(adminId),
        reviewNotes,
        reviewedAt: new Date()
    };

    // Validate ownership eligibility before approval.
    if (claimStatus === 'Approved') {
        const account = await accountCollection.findOne({
            _id: claim.businessAccountId,
            verificationStatus: 'Verified'
        });

        if (account === null) {
            throw 'Verified business account not found';
        }

        const location = await locationCollection.findOne({
            _id: claim.locationId,
            listingStatus: 'Approved',
            primaryBusinessAccountId: null
        });

        if (location === null) {
            throw 'Location is unavailable for ownership approval';
        }
    }

    // Conditionally review the pending claim.
    const reviewedClaim = await claimCollection.findOneAndUpdate(
        {
            _id: claimId,
            claimStatus: 'Pending'
        },
        {
            $set: reviewData
        },
        {
            returnDocument: 'after'
        }
    );

    if (reviewedClaim === null) {
        throw 'Business claim has already been reviewed';
    }

    let locationUpdated = false;
    let accountUpdated = false;

    if (claimStatus === 'Approved') {
        try {
            // Assign ownership only if the location remains unclaimed.
            const locationResult = await locationCollection.updateOne(
                {
                    _id: claim.locationId,
                    listingStatus: 'Approved',
                    primaryBusinessAccountId: null
                },
                {
                    $set: {
                        primaryBusinessAccountId: claim.businessAccountId,
                        updatedAt: new Date()
                    }
                }
            );

            if (locationResult.modifiedCount !== 1) {
                throw 'Could not assign location ownership';
            }

            locationUpdated = true;

            // Add the location to the business account.
            const accountResult = await accountCollection.updateOne(
                {
                    _id: claim.businessAccountId,
                    verificationStatus: 'Verified',
                    managedLocationIds: { $ne: claim.locationId }
                },
                {
                    $addToSet: {
                        managedLocationIds: claim.locationId
                    },
                    $set: {
                        updatedAt: new Date()
                    }
                }
            );

            if (accountResult.modifiedCount !== 1) {
                throw 'Could not update managed locations';
            }

            accountUpdated = true;

        } catch (e) {
            // Compensating rollback operations.
            try {
                if (accountUpdated) {
                    await accountCollection.updateOne(
                        { _id: claim.businessAccountId },
                        {
                            $pull: {
                                managedLocationIds: claim.locationId
                            },
                            $set: {
                                updatedAt: new Date()
                            }
                        }
                    );
                }

                if (locationUpdated) {
                    await locationCollection.updateOne(
                        {
                            _id: claim.locationId,
                            primaryBusinessAccountId: claim.businessAccountId
                        },
                        {
                            $set: {
                                primaryBusinessAccountId: null,
                                updatedAt: new Date()
                            }
                        }
                    );
                }

                await claimCollection.updateOne(
                    {
                        _id: claimId,
                        claimStatus: 'Approved',
                        reviewedBy: reviewData.reviewedBy,
                        reviewedAt: reviewData.reviewedAt
                    },
                    {
                        $set: {
                            claimStatus: 'Pending',
                            reviewedBy: null,
                            reviewNotes: null,
                            reviewedAt: null
                        }
                    }
                );

            } catch (rollbackError) {
                console.error('Ownership approval rollback failed:', rollbackError);
                throw new Error('Ownership approval requires manual reconciliation');
            }

            throw e;
        }
    }

    return {
        ...reviewedClaim,
        _id: reviewedClaim._id.toString(),
        businessAccountId: reviewedClaim.businessAccountId.toString(),
        locationId: reviewedClaim.locationId.toString(),
        reviewedBy: reviewedClaim.reviewedBy.toString()
    };
};

export const getBusinessClaimsByAccountId = async (businessAccountId) => {
    businessAccountId = checkId(
        businessAccountId,
        'Business account ID'
    );

    const claimCollection = await businessClaims();

    const claims = await claimCollection.find({
        businessAccountId: new ObjectId(businessAccountId)
    }).sort({ createdAt: -1 }).toArray();

    return claims.map((claim) => ({
        ...claim,
        _id: claim._id.toString(),
        businessAccountId: claim.businessAccountId.toString(),
        locationId: claim.locationId.toString(),
        reviewedBy: claim.reviewedBy
            ? claim.reviewedBy.toString()
            : null
    }));
};

export const getClaimableLocations = async () => {
    const locationCollection = await locations();

    const claimableLocations = await locationCollection.find(
        {
            listingStatus: 'Approved',
            primaryBusinessAccountId: null
        },
        {
            projection: {
                name: 1,
                address: 1,
                neighborhood: 1
            }
        }
    ).sort({ name: 1 }).toArray();

    return claimableLocations.map((location) => ({
        ...location,
        _id: location._id.toString()
    }));
};
