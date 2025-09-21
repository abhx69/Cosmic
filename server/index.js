const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const cors = require('cors');
const admin = require('firebase-admin');
const fetch = require('node-fetch');

// --- INITIALIZATION ---
// This block ensures your Firebase Admin SDK is set up correctly.
try {
    const serviceAccount = require('./config/serviceAccountKey.json');
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
} catch (error) {
    console.error("🔥 FATAL ERROR: Could not initialize Firebase Admin SDK. Make sure your serviceAccountKey.json is in the /config folder.", error);
    process.exit(1); // Stop the server if Firebase can't connect.
}

const app = express();
app.use(cors()); // Use cors for all HTTP routes
app.use(express.json({ limit: '50mb' })); // Increase JSON limit for file imports

const server = http.createServer(app);

// --- SOCKET.IO SERVER SETUP ---
// This includes the crucial CORS configuration that allows your frontend to connect.
const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000", // Your Next.js frontend URL
    methods: ["GET", "POST"]
  }
});

// --- API ROUTES ---
// Your existing API routes will continue to work perfectly.
const authRoutes = require('./api/authRoutes');
const chatRoutes = require('./api/chatRoutes');
const userRoutes = require('./api/userRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/users', userRoutes);

// --- ALL REAL-TIME LOGIC ---
const AI_SERVICE_URL = 'http://localhost:5002/ask';

io.on('connection', (socket) => {
    console.log('✅ Real-time connection established:', socket.id);

    socket.on('joinRoom', (roomId) => {
        socket.join(roomId);
        console.log(`Socket ${socket.id} joined room ${roomId}`);
    });

    socket.on('leaveRoom', (roomId) => {
        socket.leave(roomId);
        console.log(`Socket ${socket.id} left room ${roomId}`);
    });

    socket.on('analyzeChat', async (data) => {
        const { roomId } = data;
        console.log(`Analysis requested for room ${roomId}`);
        
        try {
            const db = admin.firestore();
            const messagesRef = db.collection('chats').doc(roomId).collection('messages');
            const chatRef = db.collection('chats').doc(roomId);

            const historySnapshot = await messagesRef.orderBy('timestamp', 'asc').get();
            const chatHistory = historySnapshot.docs.map(doc => `${doc.data().senderName}: ${doc.data().text}`).join('\n');

            const aiResponse = await fetch(AI_SERVICE_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ history: chatHistory, question: '', analysis_mode: true }),
            });

            if (!aiResponse.ok) throw new Error('AI service returned an error during analysis.');

            const aiData = await aiResponse.json();
            const analysisText = aiData.answer || "Analysis could not be completed.";

            await chatRef.collection('analysis').doc('latest').set({
                analysis: analysisText,
                analyzedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            console.log(`Analysis for room ${roomId} completed and saved.`);
            socket.emit('analysisComplete', { roomId });

        } catch (error) {
            console.error("Error during analysis:", error);
            socket.emit('errorMessage', { error: 'Could not perform analysis.' });
        }
    });

    socket.on('sendMessage', async (data) => {
        // --- THIS IS THE CRITICAL FIX ---
        // We now correctly read 'text' from the incoming data object.
        const { roomId, text, senderId, senderName } = data;
        const db = admin.firestore();

        // This validation prevents the server from crashing on bad data.
        if (!roomId || !text || !senderId || !senderName) {
            console.error("🔥 Invalid message data received:", data);
            return socket.emit('errorMessage', { error: 'Invalid message data received by server.' });
        }
        
        const messagesRef = db.collection('chats').doc(roomId).collection('messages');
        const chatRef = db.collection('chats').doc(roomId);
        
        const newMessage = { text, senderId, senderName, timestamp: admin.firestore.FieldValue.serverTimestamp() };
        
        try {
            const savedMessageRef = await messagesRef.add(newMessage);
            await chatRef.update({ lastMessage: { text, timestamp: new Date() } });
            
            // Send the confirmed message (with its new ID) back to everyone in the room.
            const savedMessage = { ...newMessage, id: savedMessageRef.id, timestamp: new Date() };
            io.to(roomId).emit('newMessage', savedMessage);

            // Your AI logic will now work correctly as well.
            if (text.toLowerCase().startsWith('@ai')) {
                io.in(roomId).emit('aiThinking');
                const question = text.substring(3).trim();
                const analysisDoc = await chatRef.collection('analysis').doc('latest').get();
                let context = "A user has asked a question.";
                if (analysisDoc.exists) {
                    context = analysisDoc.data().analysis;
                }
                const aiResponse = await fetch(AI_SERVICE_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ history: context, question: question, analysis_mode: false }),
                });
                if (!aiResponse.ok) throw new Error('AI service returned an error.');
                const aiData = await aiResponse.json();
                const aiAnswer = aiData.answer || "Sorry, I encountered an error.";
                const aiMessage = { text: aiAnswer, senderId: 'AI', senderName: 'Accord AI', timestamp: admin.firestore.FieldValue.serverTimestamp() };
                const savedAiMessageRef = await messagesRef.add(aiMessage);
                await chatRef.update({ lastMessage: { text: aiAnswer, timestamp: new Date() } });
                io.in(roomId).emit('newMessage', { ...aiMessage, id: savedAiMessageRef.id, timestamp: new Date() });
            }
        } catch (error) {
            console.error("🔥 Error processing sendMessage:", error);
            socket.emit('errorMessage', { error: 'Could not save message to the database.' });
        }
    });

    socket.on('disconnect', () => {
        console.log(`🔌 Socket disconnected: ${socket.id}`);
    });
});

// --- SERVER STARTUP ---
const PORT = process.env.PORT || 5001;
server.listen(PORT, () => {
  console.log(`✅ Server is live and listening on port ${PORT}`);
});

