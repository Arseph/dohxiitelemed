import type { AxiosInstance } from 'axios'
import axios from 'axios'
import { globals } from '@/globals'
import { authStorage, getAuthToken } from '@/utils/authStorage'

const API_URL = `${globals.api}`

// Several requests fail at once when a token dies; redirect only once.
let sessionExpired = false

const axiosIns: AxiosInstance = axios.create({
  baseURL: `${API_URL}/`,
  headers: {
    'Content-Type': 'multipart/form-data',
  },
  withCredentials: true,
})

const axiosJson: AxiosInstance = axios.create({
  baseURL: `${API_URL}/`,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
})

const axiosPdf: AxiosInstance = axios.create({
  baseURL: `${API_URL}/`,
  headers: {
    'Content-Type': 'application/pdf',
  },
  withCredentials: true,
})

const axiosExcel: AxiosInstance = axios.create({
  baseURL: `${API_URL}/`,
  headers: {
    Accept: 'application/vnd.ms-excel',
  },
  withCredentials: true,
})

// Read the token per request, not once at import: it changes on login/logout
// without a page reload, and may live in localStorage or sessionStorage.
for (const instance of [axiosIns, axiosJson, axiosPdf, axiosExcel]) {
  instance.interceptors.request.use(config => {
    const token = getAuthToken()
    if (token)
      config.headers.Authorization = `Bearer ${token}`

    return config
  })

  // A 401 on a request that carried a token means that token is dead (logged out
  // elsewhere, expired, or the database was switched). Without this the page stays up
  // with every call failing. Requests sent without a token, such as the login form
  // itself, are left to their callers so "wrong password" still shows normally.
  instance.interceptors.response.use(undefined, error => {
    if (error?.response?.status === 401 && error.config?.headers?.Authorization && !sessionExpired) {
      sessionExpired = true
      authStorage.clear()
      window.location.replace('/login')
    }

    return Promise.reject(error)
  })
}

export { axiosExcel, axiosIns, axiosJson, axiosPdf }
