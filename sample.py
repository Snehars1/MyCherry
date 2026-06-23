import asyncio
from agent_framework.openai import OpenAIChatClient
from dotenv import load_dotenv

load_dotenv (r"E:\MAF\.env")

async def main():
                agent = OpenAIChatClient().as_agent (
                 name = ("sample Openai agent"),
                 instructions="you are a helpful assistant that generates MAF files according to input",
                 
             )
                response= await agent.run("give me bullet points on Microsoft Agent framework in AI ")
                print(response.text)  
                
                if __name__ =="__main__":
                     asyncio.run(main())

                     