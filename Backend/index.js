import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { logRequest } from './middleware/requestLogging.js';
import apiAuth from './routes/apiAuth.js';
import apiAdmin from './routes/apiAdmin.js';
import apiSubject from './routes/apiSubjects.js';
import apiSubtopic from './routes/apiSubtopic.js';
import apiQuestion from './routes/apiQuestion.js';
import apiInterviewexperience from './routes/apiInterviewExperience.js';
import apiProgress from './routes/apiProgress.js';
import apiAi from './routes/apiAi.js';

dotenv.config();
const app = express();

app.use(logRequest);
app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
    exposedHeaders: ['X-Request-Id'],
  })
);
app.use(express.json());

app.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.send('🚀 PrepMate backend is running...');
});

// Routes
app.use('/auth', apiAuth);
app.use('/admin', apiAdmin);
app.use('/subjects', apiSubject);
app.use('/subtopics', apiSubtopic);
app.use('/questions', apiQuestion);
app.use('/interview', apiInterviewexperience);
app.use('/progress', apiProgress);
app.use('/ai', apiAi);
app.listen(5000, function(err){
    if (err) console.log("Error in server setup")
    console.log("Server listening on Port", 5000);
})
export default app;
