import 'reflect-metadata';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Controller, Module, Get, Post, Patch, Delete, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import express, { type Request, type Response } from 'express';
import { ZodError } from 'zod';
import type { Database, Tx } from './database.js';
export type Principal={id:string;name:string;role:string};
export type Context={req:Request;res:Response;user:Principal};
export type Route={method:'GET'|'POST'|'PATCH'|'DELETE';path:string;roles?:string[];handle:(c:Context)=>Promise<unknown>};
export class DomainError extends Error {constructor(public status:number,public code:string){super(code);}}
export const fail=(status:number,code:string):never=>{throw new DomainError(status,code);};
export const uid=(prefix:string)=>`${prefix}-${crypto.randomUUID()}`;
export const hash=(text:string)=>crypto.createHash('sha256').update(text).digest('hex');
export async function audit(db:Tx,user:Principal,event:string,detail:unknown){await db.query('INSERT INTO activity (id,actor,event,detail) VALUES ($1,$2,$3,$4)',[uid('evt'),user.name,event,JSON.stringify(detail)]);}
export async function authTables(db:Database){await db.exec(`
CREATE TABLE IF NOT EXISTS demo_users (id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS auth_sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES demo_users(id),expires_at TIMESTAMPTZ NOT NULL);
