import { useEffect, useState } from 'react'
import Header from '../components/Header.jsx'
import BottomNav from '../components/BottomNav.jsx'
import { Link, useNavigate } from 'react-router-dom'
import { authRequest, uploadProfileImage } from '../api/auth.js'
import '../ptFeedBackPage.css'
import './AccountPage.css'

function AccountPage() {
    const [account, setAccount] = useState(null)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const navigate = useNavigate()
    const [profileImage, setProfileImage] = useState(null)
    const [displayName, setDisplayName] = useState('')
    const [savingName, setSavingName] = useState(false)

    useEffect(() => {
        let active = true

        authRequest('me')
            .then(({ user }) => {
                if (active) {
                    setAccount(user)
                    setProfileImage(user.profileImage || null)
                    setDisplayName(user.displayName || '')
                }
            })
            .catch(error => {
                if (!active) return
                if (error.status === 401) navigate('/signin', { replace: true })
                else setError('Could not load your account. Refresh the page to try again.')
            })

        return () => { active = false }
    }, [navigate])

    async function handleSaveDisplayName() {
        const trimmedName = displayName.trim()

        if (!trimmedName || trimmedName.length > 30) {
            setError('Display name must be between 1 and 30 characters.')
            return
        }

        if (trimmedName === (account.displayName || '')) return
        if (savingName) return

        setSavingName(true)
        setError('')
        setMessage('')

        try {
            const { user } = await authRequest(
                'display-name',
                { displayName: trimmedName },
                'PUT'
            )

            setAccount(user)
            setDisplayName(user.displayName)
            setMessage('')
        } catch (error) {
            setError(error.message)
        } finally {
            setSavingName(false)
        }
    }

    function handleResetPassword() {
        navigate('/reset-password', {
            state: { from: 'account' }
        })
    }

    return (
        <div className="account-page">
            <Header />
            <button
                className="account-back"
                type="button"
                onClick={() => navigate(-1)}
            >
                ‹ Back
            </button>

            <main className="account-main">

                <h1 className="account-title">Account</h1>

                {error && (
                    <p className="account-error" role="alert">
                        {error}
                    </p>
                )}

                {!account && !error && (
                    <p className="account-loading" role="status">
                        Loading your account…
                    </p>
                )}

                {account && (
                    <div className="account-profile">

                        <label className="account-avatar" title="Change profile picture">
                            {profileImage ? (
                                <img
                                    src={profileImage}
                                    alt=""
                                    onError={() => setProfileImage(null)}
                                />
                            ) : (
                                <svg
                                    viewBox="0 0 100 100"
                                    role="img"
                                    aria-label="Default profile picture"
                                >
                                    <circle cx="50" cy="50" r="45" fill="#ccc" />
                                </svg>
                            )}

                            <input
                                type="file"
                                accept="image/*"
                                onChange={handleProfileImageChange}
                            />
                        </label>

                        <div className="account-details">
                            <div className="account-display-name">
                                <label className="account-label" htmlFor="display-name">
                                    Display Name
                                </label>

                                <input
                                    id="display-name"
                                    className="account-display-input"
                                    type="text"
                                    value={displayName}
                                    onChange={event => setDisplayName(event.target.value)}
                                    onBlur={handleSaveDisplayName}
                                    onKeyDown={event => {
                                        if (event.key === 'Enter') {
                                            event.preventDefault()
                                            event.target.blur()
                                        }
                                    }}
                                    maxLength={30}
                                    placeholder="Your name"
                                />
                            </div>

                            <div className="account-detail-row">
                                <span className="account-label">Email</span>
                                <span className="account-email">
                                    {account.email}
                                </span>
                            </div>

                            <button
                                className="reset-password-button"
                                type="button"
                                onClick={handleResetPassword}
                            >
                                Reset Password
                            </button>

                            {message && (
                                <p className="account-message" role="status">
                                    {message}
                                </p>
                            )}

                        </div>
                    </div>
                )}

            </main>
        </div>
    )

    async function handleProfileImageChange(event) {
        const file = event.target.files[0]

        if (!file) return

        if (!file.type.startsWith('image/')) {
            setError('Please select an image file.')
            return
        }

        const preview = URL.createObjectURL(file)
        setProfileImage(preview)

        setError('')
        setMessage('Uploading profile picture...')

        try {
            const { user } = await uploadProfileImage(file)
            setAccount(user)
            setProfileImage(user.profileImage)
            setMessage('')
        } catch (error) {
            setError(error.message)
            setMessage('')
        }
    }
}

export default AccountPage
