You are a senior Java backend engineer specializing in Spring Boot and Spring AI.
Build me a complete, production-grade Spring Boot application that exposes an
AI-powered literature screening API using Spring AI with Ollama.

════════════════════════════════════════════════
PROJECT CONTEXT
════════════════════════════════════════════════
This API serves a React frontend used by a PhD researcher to automatically
screen academic papers for relevance to their thesis topic.
The frontend sends paper metadata + the thesis topic, and the API uses a
local Ollama LLM (e.g., llama3, mistral, gemma2) to decide whether each
paper should be INCLUDE, EXCLUDE, or MAYBE for the systematic review.

════════════════════════════════════════════════
TECH STACK
════════════════════════════════════════════════
- Java 21
- Spring Boot 3.3.x
- Spring AI 1.0.x (with Ollama integration)
- Ollama running locally at http://localhost:11434
- Maven (provide complete pom.xml)
- No database needed (stateless API)

════════════════════════════════════════════════
PROJECT STRUCTURE — GENERATE ALL FILES
════════════════════════════════════════════════
Generate every file explicitly with full path and complete content:

src/
├── main/
│   ├── java/com/researcher/screener/
│   │   ├── ScreenerApplication.java
│   │   ├── config/
│   │   │   ├── CorsConfig.java
│   │   │   ├── OllamaConfig.java
│   │   │   └── RateLimitConfig.java
│   │   ├── controller/
│   │   │   └── ScreeningController.java
│   │   ├── dto/
│   │   │   ├── ScreeningRequest.java
│   │   │   └── ScreeningResponse.java
│   │   ├── service/
│   │   │   ├── ScreeningService.java
│   │   │   └── PromptBuilderService.java
│   │   ├── model/
│   │   │   └── ScreeningDecision.java (enum: INCLUDE, EXCLUDE, MAYBE)
│   │   └── exception/
│   │       ├── GlobalExceptionHandler.java
│   │       └── OllamaUnavailableException.java
│   └── resources/
│       ├── application.yml
│       ├── application-dev.yml
│       ├── application-prod.yml
│       └── prompts/
│           └── screening-prompt.st   (Spring AI StringTemplate)

════════════════════════════════════════════════
API ENDPOINT — IMPLEMENT EXACTLY THIS CONTRACT
════════════════════════════════════════════════

POST /api/screen
Content-Type: application/json

Request body:
{
  "thesis": "AI-powered systems for real-time deepfake detection...",
  "title": "Paper title here",
  "abstract": "Paper abstract here (may be null or empty)",
  "keywords": "deepfake, CNN, detection",
  "year": "2023",
  "authors": "John Doe, Jane Smith",
  "journal": "Pattern Recognition"
}

Success response (200):
{
  "decision": "INCLUDE",
  "confidence": 0.91,
  "reason": "Directly addresses real-time deepfake detection using CNN architecture,
             highly aligned with the thesis topic."
}

Error response (503):
{
  "error": "Ollama service unavailable",
  "message": "Could not reach Ollama at localhost:11434. 
              Ensure Ollama is running and the model is pulled.",
  "timestamp": "2025-03-13T10:30:00Z"
}

════════════════════════════════════════════════
ADDITIONAL ENDPOINTS
════════════════════════════════════════════════

GET /api/health
→ Returns API status + Ollama connectivity check + model name + response time
{
  "status": "UP",
  "ollama": "CONNECTED",
  "model": "llama3.2",
  "ollamaLatencyMs": 142,
  "timestamp": "2025-03-13T10:30:00Z"
}

GET /api/models
→ Queries Ollama API and returns list of locally available models
{
  "models": ["llama3.2", "mistral", "gemma2"],
  "activeModel": "llama3.2"
}

POST /api/screen/batch
Content-Type: application/json
→ Accepts a list of up to 50 papers and screens them all,
  returning results in the same order
{
  "thesis": "...",
  "papers": [ { same fields as single request } ]
}
Response:
{
  "results": [ { same as single response } ],
  "totalProcessed": 10,
  "durationMs": 4200
}

════════════════════════════════════════════════
PROMPT ENGINEERING — CORE OF THE APPLICATION
════════════════════════════════════════════════
In PromptBuilderService.java, build the screening prompt with these rules:

SYSTEM PROMPT (set as system message):
"""
You are an expert academic research assistant specializing in systematic
literature reviews. Your task is to screen academic papers for inclusion
in a PhD systematic review.

You MUST respond ONLY with a valid JSON object. No explanation, no markdown,
no code fences. Only raw JSON in exactly this format:
{
  "decision": "INCLUDE" or "EXCLUDE" or "MAYBE",
  "confidence": <float between 0.0 and 1.0>,
  "reason": "<one or two sentences explaining the decision>"
}

Screening criteria:
- INCLUDE: Paper is directly relevant to the PhD topic, addresses the 
  core research question, uses relevant methods, or provides foundational 
  knowledge
- EXCLUDE: Paper is clearly unrelated, off-topic, or does not contribute 
  to the research area
- MAYBE: Paper is tangentially related, may provide useful context, 
  or relevance is uncertain due to missing abstract
- confidence: your certainty in the decision (0.9+ = very certain,
  0.5-0.7 = uncertain, below 0.5 = use MAYBE)
"""

USER PROMPT template (use Spring AI StringTemplate in screening-prompt.st):
"""
PhD Research Topic:
{thesis}

Paper to screen:
- Title: {title}
- Authors: {authors}
- Journal: {journal}
- Year: {year}
- Keywords: {keywords}
- Abstract: {abstract}

Based on the PhD topic above, screen this paper and respond with JSON only.
"""

IMPORTANT PROMPT RULES to implement in PromptBuilderService:
- If abstract is null/blank: replace with "[Abstract not available — 
  screen based on title and keywords only]"
- If keywords is null/blank: replace with "[No keywords provided]"
- Truncate abstract to max 1500 characters to avoid context overflow
- Truncate thesis to max 500 characters
- Log the full prompt at DEBUG level for troubleshooting

════════════════════════════════════════════════
RESPONSE PARSING — IMPLEMENT ROBUSTLY
════════════════════════════════════════════════
In ScreeningService.java, parse the LLM response defensively:

1. Extract JSON from response: strip any markdown fences (```json ... ```)
   using regex: extract content between first { and last }
2. Parse with Jackson ObjectMapper
3. Validate: decision must be INCLUDE/EXCLUDE/MAYBE (case-insensitive)
4. Validate: confidence must be between 0.0 and 1.0
5. If confidence is missing: derive from decision 
   (INCLUDE=0.75, EXCLUDE=0.80, MAYBE=0.55)
6. If parsing fails entirely: return fallback response:
   { decision: MAYBE, confidence: 0.0, 
     reason: "AI response could not be parsed. Manual review required." }
7. Log raw LLM response at DEBUG level always
8. Log parse failures at WARN level with the raw response included

════════════════════════════════════════════════
CONFIGURATION — application.yml
════════════════════════════════════════════════
spring:
  application:
    name: literature-screener
  ai:
    ollama:
      base-url: http://localhost:11434
      chat:
        model: llama3.2
        options:
          temperature: 0.1        # Low temperature for consistent decisions
          top-p: 0.9
          num-predict: 300        # Limit output tokens (JSON only needed)
          
screener:
  ollama:
    timeout-seconds: 60
    max-retries: 2
    retry-delay-ms: 1000
  rate-limit:
    requests-per-minute: 60
  batch:
    max-size: 50

════════════════════════════════════════════════
BEST PRACTICES — IMPLEMENT ALL
════════════════════════════════════════════════

1. CORS CONFIGURATION (CorsConfig.java)
   - Allow origin: http://localhost:3000, http://localhost:5173 (Vite default)
   - Allow all standard HTTP methods
   - Allow Content-Type, Authorization headers
   - Use @Configuration + WebMvcConfigurer (NOT @CrossOrigin on controller)

2. INPUT VALIDATION (ScreeningRequest.java)
   - @NotBlank on thesis and title fields
   - @Size(max=5000) on abstract
   - @Size(max=1000) on thesis  
   - Return 400 with field-level error messages for invalid input
   - Use @Valid in controller + @RestControllerAdvice for error handling

3. ERROR HANDLING (GlobalExceptionHandler.java)
   - Handle: MethodArgumentNotValidException → 400 with field errors
   - Handle: OllamaUnavailableException → 503 with helpful message
   - Handle: JsonParseException → 500 with safe message (no stack trace to client)
   - Handle: Exception (catch-all) → 500 with generic message
   - Always include: error, message, timestamp fields in error response
   - Never expose stack traces to the client
   - Log all exceptions at ERROR level with full stack trace server-side

4. RETRY LOGIC (ScreeningService.java)
   - If Ollama call fails (timeout or connection refused): retry up to 2 times
   - Exponential backoff: 1s, then 2s between retries
   - After all retries fail: throw OllamaUnavailableException
   - Log each retry attempt at WARN level

5. TIMEOUT HANDLING
   - Configure RestClient/WebClient with 60s read timeout for Ollama
   - Return 504 Gateway Timeout if Ollama exceeds timeout
   - Include timeout value in error message so researcher can adjust

6. LOGGING (use SLF4J + Logback)
   - INFO: every screening request (title truncated to 80 chars) + decision + confidence
   - DEBUG: full prompt sent to Ollama, raw response received
   - WARN: parse failures, retries, slow responses (>10s)
   - ERROR: all exceptions with stack traces
   - Log format: include timestamp, level, class, thread name
   - In application-dev.yml: set screener package to DEBUG
   - In application-prod.yml: set screener package to INFO

7. RATE LIMITING (RateLimitConfig.java)
   - Simple in-memory rate limiter: max 60 requests/minute per IP
   - Return 429 Too Many Requests with Retry-After header if exceeded
   - Use a ConcurrentHashMap + sliding window approach
   - Log rate limit hits at WARN level

8. HEALTH CHECK (HealthController or use Spring Actuator)
   - /api/health: custom endpoint that actually pings Ollama
   - Include Ollama round-trip latency in response
   - Include currently loaded model name
   - Do NOT expose sensitive Spring Actuator endpoints in prod

9. REQUEST/RESPONSE LOGGING FILTER
   - Log all incoming requests: method, path, IP, body size
   - Log all outgoing responses: status code, duration ms
   - Implement as a servlet Filter or HandlerInterceptor
   - Mask thesis content in logs (truncate to 100 chars)

10. JACKSON CONFIGURATION
    - Configure ObjectMapper: FAIL_ON_UNKNOWN_PROPERTIES = false
    - Serialize enums as strings (not ordinal)
    - Include NON_NULL fields only in responses
    - Use @JsonProperty for explicit field naming

════════════════════════════════════════════════
pom.xml — INCLUDE EXACTLY THESE DEPENDENCIES
════════════════════════════════════════════════
- spring-boot-starter-web
- spring-boot-starter-validation
- spring-boot-starter-actuator
- spring-ai-ollama-spring-boot-starter (version 1.0.0)
- spring-boot-starter-aop (for retry logic)
- jackson-databind (via spring-boot-starter-web)
- lombok (for @Slf4j, @Data, @Builder, @RequiredArgsConstructor)
- spring-boot-starter-test + mockito (test scope)
- spring-boot-devtools (optional, development only)

════════════════════════════════════════════════
TESTING — GENERATE THESE TEST CLASSES
════════════════════════════════════════════════

1. ScreeningControllerTest.java
   - Test POST /api/screen with valid request → 200 + valid JSON
   - Test POST /api/screen with missing title → 400 + field error
   - Test POST /api/screen with missing thesis → 400 + field error
   - Test GET /api/health → 200
   - Mock ScreeningService with @MockBean

2. ScreeningServiceTest.java
   - Test successful response parsing: INCLUDE with confidence
   - Test response with markdown fences stripped correctly
   - Test malformed JSON response → fallback MAYBE returned
   - Test null abstract handled gracefully
   - Test confidence clamped between 0.0 and 1.0
   - Mock ChatClient with Mockito

3. PromptBuilderServiceTest.java
   - Test abstract truncated at 1500 chars
   - Test null abstract replaced with fallback text
   - Test thesis truncated at 500 chars
   - Test all fields present in built prompt

════════════════════════════════════════════════
README.md — GENERATE THIS FILE TOO
════════════════════════════════════════════════
Include:
- Prerequisites: Java 21, Maven, Ollama installed
- Step-by-step setup:
    1. Install Ollama: https://ollama.ai
    2. Pull model: ollama pull llama3.2
    3. Clone repo and run: mvn spring-boot:run
    4. Test: curl -X POST http://localhost:8080/api/health
- How to change the Ollama model (in application.yml)
- How to configure CORS for a custom frontend URL
- Recommended models for this use case:
    Best quality : llama3.1:8b or mistral:7b
    Fastest      : gemma2:2b or llama3.2:3b
    Balanced     : llama3.2 (default)
- Troubleshooting section:
    CORS errors, Ollama not running, model not found, 
    JSON parse failures, timeout issues

════════════════════════════════════════════════
FINAL INSTRUCTIONS
════════════════════════════════════════════════
- Generate EVERY file with its COMPLETE content, no placeholders
- Show full file path before each file as a comment
- Use Lombok everywhere to reduce boilerplate
- Use Java records for DTOs where appropriate (Java 21)
- No TODO comments — implement everything fully
- After all files, provide a "Quick Start" section:
    mvn clean install
    mvn spring-boot:run
    curl test command for /api/screen