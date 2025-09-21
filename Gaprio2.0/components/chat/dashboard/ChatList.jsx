"use client";
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';

// --- Icon Imports ---
import { FiPlus, FiSearch, FiUserX, FiLogOut } from 'react-icons/fi';

export default function ChatList({ chats, user, activeChatId, onSelectChat, onNewChat, onLeaveChat, onLogout }) {
    const [searchTerm, setSearchTerm] = useState('');
    const [hoveredChatId, setHoveredChatId] = useState(null);

    const getChatDisplayName = (chat) => {
        if (chat.isGroup) {
            return chat.name;
        }
        const otherUserId = chat.members.find(uid => uid !== user.uid);
        return chat.participantInfo?.[otherUserId] || 'Direct Message';
    };

    const filteredChats = chats.filter(chat => 
        getChatDisplayName(chat).toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        // --- FIX: The entire component is a flex column with full height ---
        // This is the key to solving the full-page scroll issue.
        <div className="flex flex-col h-full bg-gray-800">
            {/* --- NEW: Modern Header --- */}
            <header className="flex items-center justify-between p-4 border-b border-gray-700 flex-shrink-0">
                <div className="flex items-center">
                    <Image src="/logo.png" alt="Logo" width={32} height={32} onError={(e) => { e.currentTarget.src = 'https://placehold.co/40x40/7c3aed/ffffff?text=G'; }} />
                    <h1 className="text-xl font-bold ml-3 text-white">Chats</h1>
                </div>
                <div className="flex items-center space-x-2">
                     <motion.button 
                        whileHover={{scale: 1.1}} whileTap={{scale: 0.9}} 
                        onClick={onNewChat} 
                        className="p-2 rounded-full text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
                        title="New Conversation"
                    >
                        <FiPlus size={20} />
                    </motion.button>
                    <motion.button 
                        whileHover={{scale: 1.1}} whileTap={{scale: 0.9}} 
                        onClick={onLogout} 
                        className="p-2 rounded-full text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
                        title="Logout"
                    >
                        <FiLogOut size={20} />
                    </motion.button>
                </div>
            </header>
            
            {/* --- Search Bar Section --- */}
            <div className="p-4 border-b border-gray-700 flex-shrink-0">
                <div className="relative">
                    <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input 
                        type="text"
                        placeholder="Search chats..."
                        className="w-full bg-gray-700 text-white placeholder-gray-400 rounded-lg py-2 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {/* --- FIX: Scrollable Chat List Container --- */}
            {/* 'flex-1' makes this div take up all available space, and 'overflow-y-auto' makes IT scrollable, not the page. */}
            <div className="flex-1 overflow-y-auto">
                <AnimatePresence>
                    {filteredChats.length > 0 ? (
                        filteredChats.map(chat => {
                            const displayName = getChatDisplayName(chat);
                            const lastMessage = chat.lastMessage?.text || 'No messages yet...';
                            const isActive = chat.id === activeChatId;

                            return (
                                <motion.div 
                                    key={chat.id}
                                    layout
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    onClick={() => onSelectChat(chat)}
                                    onMouseEnter={() => setHoveredChatId(chat.id)}
                                    onMouseLeave={() => setHoveredChatId(null)}
                                    className={`flex items-center justify-between p-4 cursor-pointer border-b border-gray-700/50 transition-colors ${isActive ? 'bg-indigo-500/20' : 'hover:bg-gray-700/50'}`}
                                >
                                    <div className="flex-1 overflow-hidden">
                                        <h3 className={`font-semibold truncate ${isActive ? 'text-white' : 'text-gray-200'}`}>{displayName}</h3>
                                        <p className="text-sm text-gray-400 truncate">{lastMessage}</p>
                                    </div>
                                    <AnimatePresence>
                                        {hoveredChatId === chat.id && (
                                            <motion.button
                                                initial={{ opacity: 0, scale: 0.5 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                exit={{ opacity: 0, scale: 0.5 }}
                                                onClick={(e) => { e.stopPropagation(); onLeaveChat(chat.id); }}
                                                className="ml-2 p-2 rounded-full text-gray-500 hover:bg-red-500/20 hover:text-red-400 transition-colors"
                                                title="Leave Chat"
                                            >
                                                <FiUserX />
                                            </motion.button>
                                        )}
                                    </AnimatePresence>
                                </motion.div>
                            );
                        })
                    ) : (
                        <div className="text-center text-gray-500 p-8">
                            <p>No chats found.</p>
                        </div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
