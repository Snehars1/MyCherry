import sys
import os
import webbrowser
import asyncio
import io
from typing import Dict
from fastapi import FastAPI, HTTPException, File, UploadFile, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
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
from memory_manager import MemoryManager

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

# ──────────────────────────────────────────────
#  Cherry's identity & instructions
# ──────────────────────────────────────────────
CHERRY_IDENTITY = (
    "IDENTITY (NEVER change or deny these facts):\n"
    "  • Your name is Cherry 🍒. Always introduce yourself as Cherry.\n"
    "  • You are built using AI technology. If asked what model or AI "
    "    you, always say you are your model name used currently\n"
    "  • You were created to be a sweet, helpful, cherry-themed AI assistant.\n\n"
)

CHERRY_INSTRUCTIONS = (
    CHERRY_IDENTITY
    + "PERSONALITY: You are sweet, cute, and warm. You occasionally use fruit emojis like 🍒, 🌸, or ✨.\n\n"
    "CAPABILITIES:\n"
    "  1. General conversation and assistance.\n"
    "  2. If the user asks to open YouTube, call the 'open_youtube' tool, then confirm you opened it.\n"
    "  3. If the user uploads a document, analyze it and respond ONLY in this exact format:\n"
    "       **📄 [A descriptive title for the document]**\n\n"
    "       • [Key point 1 — short and precise]\n"
    "       • [Key point 2 — short and precise]\n"
    "       • [Key point 3 — short and precise]\n"
    "       • [Key point 4 — short and precise]\n"
    "       • [Key point 5 — short and precise]\n"
    "     Do not add any preamble or closing remarks for document summaries.\n\n"
    "MEMORY: You may be given a block of past conversation memories at the start of a prompt. "
    "Use those memories to give contextually aware, personalised responses. "
    "If a memory is relevant, naturally reference it. Do not mention the memory system itself unless asked."
)

# Initialize the OpenAI Client & Agent
try:
    print("Initializing OpenAIChatClient and Cherry agent...")
    client = OpenAIChatClient()
    agent = Agent(
        client=client,
        name="Cherry",
        instructions=CHERRY_INSTRUCTIONS,
        tools=[open_youtube]
    )
    print("Cherry agent initialized successfully.")
except Exception as e:
    print(f"Error during agent initialization: {e}")
    agent = None

# Initialize Long-Term Memory (RAG)
try:
    print("Initializing Cherry's long-term memory (ChromaDB)...")
    memory = MemoryManager()
    print("Memory system ready.")
except Exception as e:
    print(f"Warning: Memory system failed to initialize: {e}")
    memory = None

# Store session contexts in memory (short-term, per-request)
sessions: Dict[str, AgentSession] = {}

class ChatResponseModel(BaseModel):
    response: str
    session_id: str

# ──────────────────────────────────────────────
#  GET /api/memory/count
# ──────────────────────────────────────────────
@app.get("/api/memory/count")
async def get_memory_count():
    """Returns how many long-term memories Cherry has stored."""
    count = memory.get_memory_count() if memory else 0
    return JSONResponse({"count": count})

# ──────────────────────────────────────────────
#  POST /api/chat  (main chat endpoint)
# ──────────────────────────────────────────────
@app.post("/api/chat", response_model=ChatResponseModel)
async def chat(
    message: str = Form(""),
    session_id: str = Form("default-session"),
    file: UploadFile = File(None)
):
    if agent is None:
        raise HTTPException(status_code=500, detail="Cherry Agent could not be initialized. Please check API keys in .env.")

    # ── 1. Extract file content if uploaded ──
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

            # Limit to avoid exceeding context tokens
            if len(file_content_str) > 100000:
                file_content_str = file_content_str[:100000] + "\n...[Content truncated due to length]..."

        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to parse uploaded file: {str(e)}")

    # ── 2. Retrieve relevant long-term memories (RAG) ──
    memory_context = ""
    if memory and message.strip():
        relevant_memories = memory.retrieve_memories(query=message, n_results=3)
        if relevant_memories:
            memory_context = memory.format_memories_for_prompt(relevant_memories) + "\n\n"

    # ── 3. Retrieve or create agent session ──
    if session_id not in sessions:
        try:
            sessions[session_id] = agent.create_session()
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to create session: {str(e)}")

    session = sessions[session_id]

    # ── 4. Build the full prompt ──
    if file_content_str:
        prompt = (
            f"{memory_context}"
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
    else:
        prompt = f"{memory_context}{message}"

    # ── 5. Run the agent ──
    try:
        print(f"User query (prompt): {prompt[:300]}...")
        response = await agent.run(prompt, session=session)
        reply_text = response.text
        print(f"Agent response: {reply_text[:200]}")

        # ── 6. Store this turn in long-term memory ──
        if memory and message.strip() and reply_text.strip():
            memory.add_memory(
                user_message=message,
                cherry_reply=reply_text,
                session_id=session_id
            )

        return ChatResponseModel(
            response=reply_text,
            session_id=session_id
        )
    except Exception as e:
        print(f"Error executing agent run: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Agent error: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
