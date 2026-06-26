"""
memory_manager.py
-----------------
Manages Cherry's long-term memory using ChromaDB as a local vector database.
Implements a RAG (Retrieval-Augmented Generation) pattern:
  - Every conversation turn is embedded and stored persistently.
  - On each new query, semantically similar past memories are retrieved and
    injected into the prompt so Cherry can recall past interactions.
"""

import os
import time
import random
import chromadb
from chromadb.utils import embedding_functions


# Path where ChromaDB will persist the vector store on disk
MEMORY_DIR = os.path.join(os.path.dirname(__file__), "cherry_memory")

# Embedding model — runs fully locally (no API key needed)
EMBED_MODEL_NAME = "all-MiniLM-L6-v2"


class MemoryManager:
    """Handles storage and retrieval of Cherry's long-term memories."""

    def __init__(self):
        os.makedirs(MEMORY_DIR, exist_ok=True)
        print(f"[Memory] Initializing ChromaDB at: {MEMORY_DIR}")

        # Persistent client — survives server restarts
        self.client = chromadb.PersistentClient(path=MEMORY_DIR)

        # Local sentence-transformer embeddings (no external API)
        self.embed_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
            model_name=EMBED_MODEL_NAME
        )

        # Create or load the memories collection
        self.collection = self.client.get_or_create_collection(
            name="cherry_memories",
            embedding_function=self.embed_fn,
            metadata={"hnsw:space": "cosine"},
        )

        count = self.collection.count()
        print(f"[Memory] Loaded collection with {count} stored memories.")

    def add_memory(self, user_message: str, cherry_reply: str, session_id: str = "default"):
        """Store a conversation turn as a memory entry."""
        if not user_message.strip() or not cherry_reply.strip():
            return

        # Combine user + reply into a single searchable document
        memory_text = f"User said: {user_message.strip()}\nCherry replied: {cherry_reply.strip()}"

        # Generate a unique ID using timestamp + random suffix
        uid = f"mem_{int(time.time() * 1000)}_{random.randint(1000, 9999)}"

        self.collection.add(
            documents=[memory_text],
            metadatas=[{
                "session_id": session_id,
                "timestamp": str(time.time()),
                "user_message": user_message[:500],
            }],
            ids=[uid],
        )
        print(f"[Memory] Stored memory (id={uid}). Total: {self.collection.count()}")

    def retrieve_memories(self, query: str, n_results: int = 3) -> list[str]:
        """Retrieve the top-N most relevant memories for a given query."""
        total = self.collection.count()
        if total == 0:
            return []

        # Cap n_results to however many memories exist
        n = min(n_results, total)

        try:
            results = self.collection.query(
                query_texts=[query],
                n_results=n,
            )
            docs = results.get("documents", [[]])[0]
            return docs
        except Exception as e:
            print(f"[Memory] Retrieval error: {e}")
            return []

    def get_memory_count(self) -> int:
        """Return the total number of stored memories."""
        return self.collection.count()

    def format_memories_for_prompt(self, memories: list[str]) -> str:
        """Format retrieved memories as a context block for the LLM prompt."""
        if not memories:
            return ""
        lines = ["[Cherry's Long-Term Memory — Relevant Past Conversations]"]
        for i, mem in enumerate(memories, 1):
            lines.append(f"  Memory {i}: {mem}")
        lines.append("[End of Memory Context]")
        return "\n".join(lines)
