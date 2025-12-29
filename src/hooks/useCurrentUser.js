// src/hooks/useCurrentUser.js
import { useEffect, useState } from 'react';
import { account, databases, Query } from '../lib/appwrite';

const databaseId = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const usersCollectionId = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;

export function useCurrentUser() {
  const [user, setUser] = useState(null);         // Appwrite auth user
  const [profile, setProfile] = useState(null);   // users collection document
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const authUser = await account.get();
        setUser(authUser);

        // Now fetch from `users` collection by email (or you can store authUser.$id in userId field)
        const res = await databases.listDocuments(
          databaseId,
          usersCollectionId,
          [Query.equal('email', authUser.email)]
        );

        if (res.documents.length > 0) {
          setProfile(res.documents[0]); // contains role, department, etc.
        } else {
          setProfile(null);
        }
      } catch (err) {
        console.error(err);
        setError(err.message || 'Failed to load user');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  return { user, profile, loading, error };
}
