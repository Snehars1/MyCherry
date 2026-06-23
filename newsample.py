import asyncio
import sys
import warnings

# Suppress experimental/warning messages from the agent framework
warnings.filterwarnings("ignore")

from agent_framework.openai import OpenAIChatClient
from dotenv import load_dotenv

load_dotenv(r"E:\MAF\.env")

async def main():
    print("Initializing OpenAIChatClient agent...")
    agent = OpenAIChatClient().as_agent(
        name="sample Openai agent",
        instructions="you are a helpful assistant that generates MAF files according to input",
    )
    
    print("Sending request to OpenRouter (this might take a few seconds)...")
    try:
        response = await agent.run("give me bullet points on Microsoft Agent framework in AI ")
        
        # Configure stdout encoding to UTF-8 to prevent encoding crashes on Windows console
        try:
            sys.stdout.reconfigure(encoding='utf-8')
        except AttributeError:
            pass
            
        print("\nResponse from Agent:")
        print(response.text)
        
    except Exception as e:
        print(f"\nError occurred: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(main())