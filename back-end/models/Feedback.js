import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'

const feedbackSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            default: randomUUID,
            unique: true,
            index: true,
        },

        projectId: {
            type: String,
            required: true,
            index: true,
        },

        projectName: {
            type: String,
            default: '',
        },

        developer: {
            type: String,
            default: '',
        },

        submitterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
            index: true,
        },

        category: {
            type: String,
            enum: ['Bugs', 'Gameplay', 'Art', 'Audio', 'Other'],
            required: true,
        },

        author: {
            type: String,
            default: 'Anonymous',
        },

        submitted: {
            type: String,
            required: true,
        },

        submittedAt: {
            type: Date,
            default: Date.now,
            index: true,
        },

        status: {
            type: String,
            enum: ['Complete', 'Incomplete', 'WIP', 'Assigned', 'Resolved', 'Archived'],
            default: 'Incomplete',
        },

        text: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000,
        },

        images: {
            type: [String],
            default: [],
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
)

feedbackSchema.index({ projectId: 1, submittedAt: -1, _id: -1 })

const Feedback = mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema) 

export default Feedback