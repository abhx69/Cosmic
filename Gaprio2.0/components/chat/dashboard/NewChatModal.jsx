"use client";
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { db } from '@/service/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { searchUser, createChat } from '@/service/api';

// --- Icon Imports ---
import { FiX, FiSearch, FiUsers, FiUserCheck, FiLoader } from 'react-icons/fi';

// This is a standalone component. You can drop it into your dashboard.
export default function NewChatModal({ currentUser, existingChats, onClose, onChatCreated }) {
    const [activeTab, setActiveTab] = useState('contacts'); // 'contacts' or 'search'
    const [contacts, setContacts] = useState([]);
    const [selectedUsers, setSelectedUsers] = useState([]);
    const [groupName, setGroupName] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    
    // For the search tab
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResult, setSearchResult] = useState(null);

    // Effect to fetch existing contacts when the 'contacts' tab is active
    useEffect(() => {
        if (activeTab !== 'contacts') return;

        const fetchContacts = async () => {
            setLoading(true);
            try {
                // 1. Find all chat documents the current user is a member of.
                const chatsRef = collection(db, 'chats');
                const q = query(chatsRef, where('members', 'array-contains', currentUser.uid));
                const querySnapshot = await getDocs(q);

                // 2. Collect all unique user IDs from those chats, excluding the current user.
                const userIds = new Set();
                querySnapshot.forEach(doc => {
                    doc.data().members.forEach(memberId => {
                        if (memberId !== currentUser.uid) userIds.add(memberId);
                    });
                });

                // 3. If there are any contacts, fetch their full user profiles.
                if (userIds.size > 0) {
                    const usersRef = collection(db, 'users');
                    const usersQuery = query(usersRef, where('uid', 'in', Array.from(userIds)));
                    const usersSnapshot = await getDocs(usersQuery);
                    setContacts(usersSnapshot.docs.map(doc => doc.data()));
                }
            } catch (err) {
                setError('Could not load contacts.');
            } finally {
                setLoading(false);
            }
        };
        fetchContacts();
    }, [currentUser, activeTab]);

    const handleUserSelect = (user) => {
        // Toggle selection: add user if not selected, remove if already selected.
        setSelectedUsers(prev =>
            prev.some(u => u.uid === user.uid)
                ? prev.filter(u => u.uid !== user.uid)
                : [...prev, user]
        );
    };

    const handleSearch = async (e) => {
        e.preventDefault();
        if (searchTerm.trim().length < 2) {
            setError("Please enter at least 2 characters to search.");
            return;
        }
        setLoading(true);
        setError('');
        setSearchResult(null);
        try {
            const user = await searchUser(searchTerm);
            if (user) {
                setSearchResult(user);
            } else {
                setError('No user found with that username.');
            }
        } catch (err) {
            setError('An error occurred during search.');
        } finally {
            setLoading(false);
        }
    };

    const handleCreateChat = async () => {
        if (selectedUsers.length === 0) {
            setError('Please select at least one user.');
            return;
        }
        const isGroup = selectedUsers.length > 1;
        if (isGroup && !groupName.trim()) {
            setError('Please enter a group name for chats with more than one person.');
            return;
        }

        // If it's a 1-on-1 chat, check if a conversation already exists to avoid duplicates.
        if (!isGroup) {
            const otherUser = selectedUsers[0];
            const existingChat = existingChats.find(chat => 
                !chat.isGroup && chat.members.includes(otherUser.uid)
            );
            if (existingChat) {
                onChatCreated(existingChat); // Open the existing chat
                return;
            }
        }

        setLoading(true);
        try {
            const memberUIDs = [...selectedUsers.map(u => u.uid), currentUser.uid];
            const participantInfo = {};
            [...selectedUsers, currentUser].forEach(user => {
                participantInfo[user.uid] = user.displayName;
            });

            const chatData = { members: memberUIDs, isGroup, name: isGroup ? groupName : '', participantInfo };
            const newChat = await createChat(chatData);
            onChatCreated(newChat); // Pass the newly created chat back to the dashboard
            onClose(); // Close the modal on success
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
            onClick={onClose}
        >
            <motion.div 
                initial={{ scale: 0.8, y: -50 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.8, y: -50 }}
                className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()}
            >
                <header className="flex items-center justify-between p-4 border-b border-gray-700 flex-shrink-0">
                    <h2 className="text-xl font-bold">New Conversation</h2>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-700 transition-colors"><FiX /></button>
                </header>

                <div className="border-b border-gray-700 flex-shrink-0">
                    <nav className="flex -mb-px">
                        <button onClick={() => setActiveTab('contacts')} className={`flex-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'contacts' ? 'text-indigo-400 border-indigo-400' : 'text-gray-400 border-transparent hover:text-white'}`}>Contacts</button>
                        <button onClick={() => setActiveTab('search')} className={`flex-1 py-3 text-sm font-medium border-b-2 ${activeTab === 'search' ? 'text-indigo-400 border-indigo-400' : 'text-gray-400 border-transparent hover:text-white'}`}>Search</button>
                    </nav>
                </div>

                <div className="p-6 space-y-4 flex-1 overflow-y-auto">
                    {/* Contacts Tab Content */}
                    {activeTab === 'contacts' && (
                        <div className="space-y-2">
                             {contacts.map(user => {
                                const isSelected = selectedUsers.some(su => su.uid === user.uid);
                                return (<div key={user.uid} onClick={() => handleUserSelect(user)} className={`p-3 flex items-center gap-3 hover:bg-gray-700 rounded-md cursor-pointer ${isSelected ? 'bg-indigo-500/20' : ''}`}>{isSelected ? <FiUserCheck className="text-indigo-400"/> : <FiUsers className="text-gray-500"/>}<div><p className="font-semibold text-white">{user.displayName}</p><p className="text-sm text-gray-400">@{user.username}</p></div></div>)
                            })}
                        </div>
                    )}
                     {/* Search Tab Content */}
                    {activeTab === 'search' && (
                        <div className="space-y-4">
                            <form onSubmit={handleSearch} className="flex gap-2"><input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search by username..." className="flex-1 bg-gray-700 rounded-md px-4 py-2 text-white outline-none focus:ring-2 focus:ring-indigo-500" /><button type="submit" className="px-4 py-2 bg-indigo-600 rounded-md hover:bg-indigo-500 disabled:opacity-50" disabled={loading}>{loading ? <FiLoader className="animate-spin" /> : <FiSearch />}</button></form>
                            {searchResult && <div onClick={() => handleUserSelect(searchResult)} className={`p-3 flex items-center gap-3 hover:bg-gray-700 rounded-md cursor-pointer ${selectedUsers.some(su => su.uid === searchResult.uid) ? 'bg-indigo-500/20' : ''}`}>{selectedUsers.some(su => su.uid === searchResult.uid) ? <FiUserCheck className="text-indigo-400"/> : <FiUsers className="text-gray-500"/>}<div><p className="font-semibold text-white">{searchResult.displayName}</p><p className="text-sm text-gray-400">@{searchResult.username}</p></div></div>}
                        </div>
                    )}

                    {selectedUsers.length > 0 && (
                        <div className="p-4 bg-gray-900/50 rounded-md space-y-3">
                            <p className="font-semibold">{selectedUsers.length > 1 ? "Group Members" : "Selected User"}:</p>
                            <div className="flex flex-wrap gap-2">{selectedUsers.map(user => (<span key={user.uid} className="flex items-center gap-2 bg-indigo-600 text-sm px-2 py-1 rounded-full text-white">{user.displayName}<button onClick={() => handleUserSelect(user)}><FiX size={14}/></button></span>))}</div>
                            {selectedUsers.length > 1 && (<input type="text" value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Enter Group Name..." className="w-full bg-gray-700 rounded-md px-4 py-2 text-white outline-none focus:ring-2 focus:ring-indigo-500" />)}
                        </div>
                    )}
                    {error && <p className="text-red-400 text-sm text-center">{error}</p>}
                </div>

                <footer className="p-4 bg-gray-800 border-t border-gray-700 flex justify-end flex-shrink-0">
                    <button onClick={handleCreateChat} disabled={selectedUsers.length === 0 || loading} className="px-6 py-2 bg-indigo-600 text-white font-semibold rounded-md hover:bg-indigo-500 disabled:bg-gray-600 disabled:cursor-not-allowed">
                        {loading ? 'Creating...' : (selectedUsers.length > 1 ? 'Create Group' : 'Start Chat')}
                    </button>
                </footer>
            </motion.div>
        </motion.div>
    );
}
