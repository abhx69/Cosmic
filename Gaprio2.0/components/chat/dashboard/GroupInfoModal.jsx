"use client";
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { collection, query, where, getDocs } from 'firebase/firestore';

// --- Icon Imports ---
import { FiX, FiUserPlus, FiUsers } from 'react-icons/fi';
import { db } from '@/service/firebase';

// This is a standalone component. You can drop it into your dashboard.
export default function GroupInfoModal({ chat, currentUser, onClose }) {
    const [contacts, setContacts] = useState([]);
    const isOwner = chat.createdBy === currentUser.uid;

    // Effect to find users you've chatted with who are NOT already in this group.
    useEffect(() => {
        if (!isOwner) return; // Only the group owner can add members.

        const fetchContacts = async () => {
            try {
                // 1. Find all users the current user has ever chatted with.
                const allContactIds = new Set();
                const chatsRef = collection(db, 'chats');
                const q = query(chatsRef, where('members', 'array-contains', currentUser.uid));
                const querySnapshot = await getDocs(q);
                querySnapshot.forEach(doc => {
                    doc.data().members.forEach(memberId => {
                        if (memberId !== currentUser.uid) allContactIds.add(memberId);
                    });
                });

                // 2. Filter out users who are already in the current group.
                const potentialMemberIds = Array.from(allContactIds).filter(id => !chat.members.includes(id));

                // 3. Fetch the full user profiles for the potential new members.
                if (potentialMemberIds.length > 0) {
                    const usersRef = collection(db, 'users');
                    const usersQuery = query(usersRef, where('uid', 'in', potentialMemberIds));
                    const usersSnapshot = await getDocs(usersQuery);
                    setContacts(usersSnapshot.docs.map(doc => doc.data()));
                }
            } catch (err) {
                console.error("Could not load contacts to add:", err);
            }
        };
        fetchContacts();
    }, [chat, currentUser, isOwner]);

    const handleRemoveMember = async (memberId) => {
        if (!window.confirm("Are you sure you want to remove this member from the group?")) return;
        try {
            await removeMemberFromGroup(chat.id, memberId);
            // The change will be reflected automatically by Firestore's real-time listener.
        } catch (error) {
            alert(error.message);
        }
    };

    const handleAddMember = async (userToAdd) => {
        try {
            await addMemberToGroup(chat.id, { uid: userToAdd.uid, displayName: userToAdd.displayName });
            // Optimistically remove the added user from the "add" list for instant UI feedback.
            setContacts(prev => prev.filter(c => c.uid !== userToAdd.uid));
        } catch (error) {
            alert(error.message);
        }
    };
    
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
            onClick={onClose} // Close modal on overlay click
        >
            <motion.div 
                initial={{ scale: 0.8, y: -50 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.8, y: -50 }}
                className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md flex flex-col max-h-[90vh]"
                onClick={e => e.stopPropagation()} // Prevent closing when clicking inside the modal
            >
                {/* Modal Header */}
                <header className="flex items-center justify-between p-4 border-b border-gray-700 flex-shrink-0">
                    <h2 className="text-xl font-bold">Group Info</h2>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-700 transition-colors">
                        <FiX />
                    </button>
                </header>

                {/* Modal Content */}
                <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                    <h3 className="font-semibold text-2xl text-white">{chat.name}</h3>
                    
                    {/* Member List Section */}
                    <div className="space-y-2">
                        <p className="font-semibold text-gray-400 flex items-center gap-2"><FiUsers /> Members ({chat.members.length})</p>
                        <ul className="max-h-40 overflow-y-auto space-y-1 pr-2">
                            {chat.members.map(uid => (
                                <li key={uid} className="flex justify-between items-center p-2 hover:bg-gray-700/50 rounded-md">
                                    <span className="text-gray-200">
                                        {chat.participantInfo?.[uid] || 'Unknown User'}
                                        {uid === chat.createdBy && <span className="text-xs text-indigo-400 ml-2 font-medium">(Owner)</span>}
                                    </span>
                                    {isOwner && uid !== currentUser.uid && (
                                        <button onClick={() => handleRemoveMember(uid)} className="text-red-500 hover:text-red-400 text-sm font-semibold transition-colors">
                                            Remove
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Add Members Section (only visible to owner) */}
                    {isOwner && contacts.length > 0 && (
                        <div className="border-t border-gray-700 pt-4 space-y-2">
                            <p className="font-semibold text-gray-400 flex items-center gap-2"><FiUserPlus/> Add to Group</p>
                            <ul className="max-h-40 overflow-y-auto space-y-1 pr-2">
                                {contacts.map(contact => (
                                    <li key={contact.uid} className="flex justify-between items-center p-2 hover:bg-gray-700/50 rounded-md">
                                        <span className="text-gray-200">{contact.displayName}</span>
                                        <button onClick={() => handleAddMember(contact)} className="text-green-500 hover:text-green-400 text-sm font-semibold transition-colors">
                                            Add
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>

                {/* Modal Footer */}
                <footer className="p-4 bg-gray-800 border-t border-gray-700 flex justify-end flex-shrink-0">
                    <button onClick={onClose} className="px-6 py-2 bg-gray-600 text-white font-semibold rounded-md hover:bg-gray-500 transition-colors">
                        Close
                    </button>
                </footer>
            </motion.div>
        </motion.div>
    );
}
