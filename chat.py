import asyncio
import sys
from agent_framework import Agent
from agent_framework.openai import OpenAIChatClient
from dotenv import load_dotenv, find_dotenv

# Load configuration from .env file
load_dotenv(find_dotenv())

# Set Windows console encoding to UTF-8 to prevent encoding crashes
try:
    sys.stdout.reconfigure(encoding='utf-8')
except AttributeError:
    pass

async def main():
    print("Initializing Agent Client...")
    
    # 1. Initialize the OpenRouter client (reads from .env)
    client = OpenAIChatClient()
    
    # 2. Create the Agent
    agent = Agent(
        client=client,
        name="Assistant",
        instructions="You are a helpful and polite AI assistant."
    )
    
    # 3. Create a session to maintain conversation history
    session = agent.create_session()
    
    print("\n==============================================")
    print("  Agent is ready! (Type 'quit' or 'exit' to stop)")
    print("==============================================\n")
    
    while True:
        try:
            user_input = input("You: ")
            if not user_input.strip():
                continue
            if user_input.lower() in ["exit", "quit"]:
                print("Goodbye!")
                break
                
            print("Thinking...")
            # Run the agent with the user input and the session
            response = await agent.run(user_input, session=session)
            
            print(f"\nAgent: {response.text}\n")
            print("-" * 50)
            
        except KeyboardInterrupt:
            print("\nGoodbye!")
            break
        except Exception as e:
            print(f"\nError: {e}\n")

if __name__ == "__main__":
    asyncio.run(main())