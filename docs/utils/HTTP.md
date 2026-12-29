# HTTP Utilities

Utilities for making HTTP requests and configuring Axios instances.

## Axios Configuration

### `configureAxiosInstance(instance: AxiosInstance): void`

Configures a custom Axios instance for the library to use.

**Parameters:**
- `instance` - Your configured Axios instance

**Example:**
```typescript
import { configureAxiosInstance } from '@amirjalili1374/ui-kit'
import axios from 'axios'

const myAxios = axios.create({
  baseURL: 'https://api.example.com',
  timeout: 10000
})

// Configure interceptors, etc.
myAxios.interceptors.request.use(/* ... */)

// Set as the library's Axios instance
configureAxiosInstance(myAxios)
```

### `getAxiosInstance(): AxiosInstance`

Gets the configured Axios instance (or default axios).

**Returns:** AxiosInstance

**Example:**
```typescript
import { getAxiosInstance } from '@amirjalili1374/ui-kit'

const axiosInstance = getAxiosInstance()
// Use the instance
```

## Fetch Wrapper

### `configureAuth(config: AuthConfig): void`

Configures authentication for the fetch wrapper.

**Parameters:**
- `config` - Authentication configuration object

**AuthConfig Interface:**
```typescript
interface AuthConfig {
  getToken: () => string | null
  apiBaseUrl: string
  onUnauthorized: () => void
}
```

**Example:**
```typescript
import { configureAuth } from '@amirjalili1374/ui-kit'

configureAuth({
  getToken: () => {
    // Get token from store or localStorage
    return localStorage.getItem('token')
  },
  apiBaseUrl: 'https://api.example.com',
  onUnauthorized: () => {
    // Handle unauthorized (redirect to login, etc.)
    router.push('/login')
  }
})
```

### `fetchWrapper(url: string, options?: RequestInit): Promise<Response>`

Generic fetch wrapper with authentication support.

**Parameters:**
- `url` - Request URL
- `options` - Fetch options

**Returns:** Promise<Response>

**Example:**
```typescript
import { fetchWrapper } from '@amirjalili1374/ui-kit'

const response = await fetchWrapper('/api/users', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json'
  }
})

const data = await response.json()
```

## App-scoped table client

~~~ts
import { UiKitPlugin } from '@amirjalili1374/ui-kit'

app.use(UiKitPlugin)
app.provide(UiKitPlugin.tableClientKey, client)
~~~

Provide the instance before mounting. Table API reads, writes and server exports can use this client for API paths. The injected transport rejects absolute and protocol-relative network endpoints. A table-specific axiosInstance overrides this and owns its routing policy. Downloads from row links keep the explicit or legacy fallback path. configureAxiosInstance is module-wide and remains available to existing consumers. App injection does not mutate it or affect standalone useDataTable.

## Internal table service

The internal apiService<TCreate, TUpdate, TResult> keeps the create and update bodies separate. TUpdate defaults to TCreate. Single-record responses expose AxiosResponse<TResult>. Collection responses stay unknown until mapped. Fetch passes params and the cancellation signal through. The generic parameter does not validate network data.
