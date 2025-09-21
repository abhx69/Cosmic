"use client";
import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { db, auth } from '@/service/firebase';
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, query, where, onSnapshot, doc, getDoc, orderBy } from 'firebase/firestore';
import * as api from '@/service/api';
import io from 'socket.io-client';

// --- Component Imports ---
import ChatList from '@/components/chat/dashboard/ChatList';
import MessagePanel from '@/components/chat/dashboard/MessagePanel';
import NewChatModal from '@/components/chat/dashboard/NewChatModal';
import GroupInfoModal from '@/components/chat/dashboard/GroupInfoModal';
import ImportChatModal from '@/components/chat/dashboard/ImportChatModal';

// --- Icon Imports ---
import { FiLoader, FiUsers } from 'react-icons/fi';

// --- Main Dashboard Component ---
export default function ChatDashboard() {
    const [user, setUser] = useState(null);
    const [chats, setChats] = useState([]);
    const [activeChat, setActiveChat] = useState(null);
    const [loading, setLoading] = useState(true);
    const [notification, setNotification] = useState('');
    const router = useRouter();

    // --- State for Modals ---
    const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
    const [isGroupInfoModalOpen, setIsGroupInfoModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);

    // --- Notification Handler ---
    const showNotification = (message) => {
        setNotification(message);
        setTimeout(() => setNotification(''), 3000); // Notification disappears after 3 seconds
    };

    // --- Authentication & User Profile Fetching ---
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            if (currentUser) {
                const userDocRef = doc(db, "users", currentUser.uid);
                getDoc(userDocRef).then(userDoc => {
                    if (userDoc.exists()) {
                        setUser(userDoc.data());
                    } else {
                        setUser({ uid: currentUser.uid, displayName: currentUser.displayName || "User", email: currentUser.email });
                    }
                    setLoading(false);
                }).catch(err => {
                    console.error("Error fetching user document:", err);
                    router.push('/chat/login');
                });
            } else {
                router.push('/chat/login');
                setLoading(false);
            }
        });
        return () => unsubscribe();
    }, [router]);

    // --- Real-time Chat Subscription ---
    useEffect(() => {
        if (!user?.uid) return;
        const chatsRef = collection(db, 'chats');
        const q = query(chatsRef, where('members', 'array-contains', user.uid));
        
        const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const userChats = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setChats(userChats);
        }, (error) => {
            console.error("Error fetching chats:", error);
        });

        return () => unsubscribe();
    }, [user]);

    // --- Event Handlers ---
    const handleLogout = async () => {
        await signOut(auth);
        router.push('/chat/login');
    };

    const handleLeaveChat = async (chatId) => {
        if (window.confirm("Are you sure you want to leave this chat?")) {
            if (activeChat?.id === chatId) setActiveChat(null);
            try {
                await api.leaveChat(chatId);
                showNotification("You have left the chat.");
            } catch (error) {
                showNotification(`Error: ${error.message}`);
            }
        }
    };
    
    if (loading || !user) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
                <FiLoader className="animate-spin text-4xl text-indigo-400" />
            </div>
        );
    }

    return (
        <>
            <Head>
                <title>Gaprio Dashboard</title>
            </Head>
            <div className='pt-24 bg-gray-800'>
                <div className="h-screen w-screen flex bg-gray-900 text-white font-sans overflow-hidden relative">
                {/* --- Notification Popup --- */}
                <AnimatePresence>
                    {notification && (
                        <motion.div
                            initial={{ opacity: 0, y: -50 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -50 }}
                            className="absolute top-5 left-1/2 -translate-x-1/2 bg-indigo-600 text-white px-6 py-2 rounded-full shadow-lg z-50"
                        >
                            {notification}
                        </motion.div>
                    )}
                </AnimatePresence>

                <aside className={`flex flex-col bg-gray-800 transition-all duration-300 ${activeChat ? 'hidden md:flex md:w-1/3 lg:w-1/4' : 'w-full md:w-1/3 lg:w-1/4'}`}>
                    <ChatList
                        chats={chats}
                        user={user}
                        activeChatId={activeChat?.id}
                        onSelectChat={setActiveChat}
                        onNewChat={() => setIsNewChatModalOpen(true)}
                        onLeaveChat={handleLeaveChat}
                        onLogout={handleLogout}
                    />
                </aside>

                <main className={`flex-1 flex flex-col transition-all duration-300 ${!activeChat ? 'hidden md:flex' : 'w-full'}`}>
                    {activeChat ? (
                        <MessagePanel
                            key={activeChat.id}
                            chat={activeChat}
                            user={user}
                            onOpenGroupInfo={() => setIsGroupInfoModalOpen(true)}
                            onOpenImportModal={() => setIsImportModalOpen(true)}
                            backToChats={() => setActiveChat(null)}
                        />
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-gray-500 text-center p-4">
                            <FiUsers size={60} />
                            <p className="mt-4 text-lg font-semibold">Welcome to Gaprio!</p>
                            <p className="text-sm">Select a conversation or start a new one.</p>
                        </div>
                    )}
                </main>

                <AnimatePresence>
                    {isNewChatModalOpen && (
                        <NewChatModal 
                            currentUser={user} 
                            existingChats={chats} 
                            onClose={() => setIsNewChatModalOpen(false)} 
                            onChatCreated={(chat) => {
                                setActiveChat(chat);
                                setIsNewChatModalOpen(false);
                            }} 
                        />
                    )}
                    {isGroupInfoModalOpen && activeChat && (
                        <GroupInfoModal 
                            chat={activeChat} 
                            currentUser={user} 
                            onClose={() => setIsGroupInfoModalOpen(false)} 
                        />
                    )}
                    {isImportModalOpen && activeChat && (
                        <ImportChatModal
                            chat={activeChat}
                            onClose={() => setIsImportModalOpen(false)}
                            onImportSuccess={() => showNotification('Chat history imported successfully!')}
                        />
                    )}
                </AnimatePresence>
            </div>
            </div>
        </>
    );
}

