import sys
import os
import webbrowser
import asyncio
import io
from typing import Dict
from fastapi import FastAPI, HTTPException, File, UploadFile, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from dotenv import load_dotenv, find_dotenv
from pypdf import PdfReader

# Suppress experimental/warning messages from the agent framework
import warnings
warnings.filterwarnings("ignore")

# Ensure UTF-8 console output on Windows
try:
    sys.stdout.reconfigure(encoding='utf-8')
except AttributeError:
    pass

# Load environment configuration from .env
load_dotenv(find_dotenv())

from agent_framework import Agent, tool
from agent_framework.openai import OpenAIChatClient
from agent_framework._sessions import AgentSession

app = FastAPI(title="Cherry Agent Service")

# Setup static files directory
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
if not os.path.exists(STATIC_DIR):
    os.makedirs(STATIC_DIR)

# Mount static files
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Serve UI index page at root
@app.get("/")
async def get_index():
    index_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"message": "Cherry frontend is not ready yet. Please build the index.html first."}

# Define the Tool for opening YouTube
@tool
def open_youtube() -> str:
    """Open YouTube in a new browser window. Use this whenever the user asks to open YouTube."""
    try:
        url = "https://www.youtube.com"
        webbrowser.open(url)
        return "YouTube has been successfully opened in a new browser window."
    except Exception as e:
        return f"Failed to open YouTube. Error: {str(e)}"

# Initialize the OpenAI Client & Agent
try:
    print("Initializing OpenAIChatClient and Cherry agent...")
    client = OpenAIChatClient()
    agent = Agent(
        client=client,
        name="Cherry",
        instructions=(
            "You are Cherry, a sweet, cute, and helpful cherry-themed AI assistant. "
            "You speak with a warm and friendly tone, occasionally using fruit emojis like 🍒, 🌸, or ✨. "
            "Your main capability is helping the user and, if they request to open YouTube, "
            "using the 'open_youtube' tool to open YouTube in their web browser. "
            "After calling the tool, politely confirm to the user that you've opened it. "
            "When you are asked to summarize or analyze a document, you MUST respond with:\n"
            "1. A bold title line (e.g. **📄 Document Title**) that names or describes the document.\n"
            "2. Exactly 5 short, precise bullet points (using • ) each on its own line summarizing the key points.\n"
            "Keep each bullet point to one or two sentences. Do not include any extra paragraphs or preamble."
        ),
        tools=[open_youtube]
    )
    print("Cherry agent initialized successfully.")
except Exception as e:
    print(f"Error during agent initialization: {e}")
    agent = None

# Store session contexts in memory
sessions: Dict[str, AgentSession] = {}

class ChatResponseModel(BaseModel):
    response: str
    session_id: str

@app.post("/api/chat", response_model=ChatResponseModel)
async def chat(
    message: str = Form(""),
    session_id: str = Form("default-session"),
    file: UploadFile = File(None)
):
    if agent is None:
        raise HTTPException(status_code=500, detail="Cherry Agent could not be initialized. Please check API keys in .env.")
    
    # Extract file content if a file is uploaded
    file_content_str = ""
    if file is not None:
        try:
            filename = file.filename or "unknown"
            file_bytes = await file.read()
            
            if filename.lower().endswith(".txt"):
                file_content_str = file_bytes.decode("utf-8", errors="ignore")
            elif filename.lower().endswith(".pdf"):
                pdf_file = io.BytesIO(file_bytes)
                reader = PdfReader(pdf_file)
                extracted_text = []
                for page in reader.pages:
                    page_text = page.extract_text()
                    if page_text:
                        extracted_text.append(page_text)
                file_content_str = "\n".join(extracted_text)
            else:
                raise HTTPException(status_code=400, detail="Unsupported file format. Please upload a .txt or .pdf file.")
                
            # Limit parsed content length to avoid exceeding context tokens
            if len(file_content_str) > 100000:
                file_content_str = file_content_str[:100000] + "\n...[Content truncated due to length]..."
                
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to parse uploaded file: {str(e)}")

    # Retrieve or create session
    if session_id not in sessions:
        try:
            sessions[session_id] = agent.create_session()
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to create session: {str(e)}")
            
    session = sessions[session_id]
    
    # Construct prompt
    prompt = message
    if file_content_str:
        prompt = (
            f"[Attached Document: {file.filename}]\n"
            f"Here is the text extracted from the document:\n"
            f"-----------------------------------------\n"
            f"{file_content_str}\n"
            f"-----------------------------------------\n"
            f"Instructions: Analyze the document above and respond ONLY in this exact format:\n"
            f"**📄 [A descriptive title for the document]**\n\n"
            f"• [Key point 1 - short and precise]\n"
            f"• [Key point 2 - short and precise]\n"
            f"• [Key point 3 - short and precise]\n"
            f"• [Key point 4 - short and precise]\n"
            f"• [Key point 5 - short and precise]\n"
            f"Do not add any other text, preamble, or closing remarks."
        )
        if message.strip():
            prompt += f"\n\nUser's additional instruction: {message}"

    try:
        print(f"User query (prompt): {prompt[:200]}...")
        # Run agent in async loop
        response = await agent.run(prompt, session=session)
        print(f"Agent response: {response.text}")
        return ChatResponseModel(
            response=response.text,
            session_id=session_id
        )
    except Exception as e:
        print(f"Error executing agent run: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Agent error: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    # Run server locally on port 8000
    uvicorn.run(app, host="127.0.0.1", port=8000)
