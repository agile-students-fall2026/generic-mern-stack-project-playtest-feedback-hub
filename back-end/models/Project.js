import mongoose from 'mongoose'

const projectSchema = new mongoose.Schema(
    {
        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        developer: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
            default: '',
        },
        gameUrl : {
            type: String,
            default: '',
            trim: true,
        },
        submitted: {
            type: String,
            required: true,
        },
        image: {
            type: String,
            default: '',
        },
        qrPath: {
            type: String,
            default: '',
        },
        visibility: {
            type: String,
            enum: ['public', 'private'],
            default: 'public',
        },
    },
    { timestamps: true }
)

const Project = mongoose.model('Project', projectSchema)

export default Project